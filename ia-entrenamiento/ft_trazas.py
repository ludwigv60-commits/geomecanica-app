"""Ajuste fino (fine-tuning) de la IA de trazas con las fotos de mapeo de Justa.

Recreación fiel del script usado el 01-nov-2026 para producir trazas_justa.onnx:
  * Red: TrazasNet (modelo.py), U-Net con MobileNetV3-Large, ~1 M parámetros.
  * Punto de partida: el modelo público de la app (trazas.onnx, entrenado con GeoCrack + DFN + taludes),
    o el último modelo de Justa si se quiere seguir mejorándolo.
  * Datos: las muestras que saca extraer_mapeos.py de los Excel de "Registro de mapeos"
    (<id>_limpia.jpg + <id>_mascara.png + <id>.json). Sin fotos repetidas y sin fotos sin líneas
    (con el paquete de nov-2026 quedan 281 fotos).
  * Las fotos se trabajan a 384 px de lado mayor, el mismo tamaño con que la app analiza la foto.
  * Modo cv  : aparta las fotos de las fechas más antiguas (grupo 0 de 5, ~49 fotos), entrena con el
               resto (1500 pasos) y mide en las apartadas. Es el "examen" honesto.
  * Modo full: entrena con todas las fotos (4000 pasos) y deja el modelo final.

Uso:
  python ft_trazas.py cv   <carpeta_muestras> <pesos_iniciales.pt|.onnx> [pasos] [salida]
  python ft_trazas.py full <carpeta_muestras> <pesos_iniciales.pt|.onnx> [pasos] [salida]
Ejemplo:
  python ft_trazas.py full datos\\muestras trazas_publico.onnx 4000 trazas_justa_nuevo
  python exportar.py trazas_justa_nuevo.pt trazas_justa_nuevo.onnx
"""
import glob, json, os, random, sys, time
import numpy as np, cv2, torch, torch.nn.functional as F
from modelo import TrazasNet

LADO = 384          # lado mayor de la foto, igual que LADO_RED en la app
RECORTE = 320       # recorte cuadrado para entrenar
LOTE = 8
GRUPOS = 5          # grupos por fecha para la validación
LR = 1e-3          # tasa de aprendizaje máxima (OneCycle)


# ------------------------------------------------------------------ datos
def cargar_muestras(carpeta):
    """Lee las muestras, quita repetidas (se queda con la de fecha más antigua) y las que no tienen líneas."""
    metas = []
    for f in sorted(glob.glob(os.path.join(carpeta, '*.json'))):
        if os.path.basename(f).startswith('_'):
            continue
        d = json.load(open(f, encoding='utf-8'))
        base = f[:-5]
        foto = next((base + '_limpia' + e for e in ('.jpg', '.png', '.jpeg') if os.path.exists(base + '_limpia' + e)), None)
        mascara = base + '_mascara.png'
        if not foto or not os.path.exists(mascara) or not d.get('estructuras'):
            continue
        metas.append((d, foto, mascara))
    # repetidas: la misma foto usada en varios reportes
    vistos, quedan = set(), []
    for d, foto, mascara in sorted(metas, key=lambda t: (t[0].get('fecha') or '', t[0]['id'])):
        grupo = {d['id'], *d.get('foto_repetida_en', [])}
        if grupo & vistos:
            continue
        vistos |= grupo
        quedan.append((d, foto, mascara))
    datos = []
    for d, foto, mascara in quedan:
        a = cv2.imdecode(np.fromfile(foto, np.uint8), cv2.IMREAD_COLOR)
        m = cv2.imdecode(np.fromfile(mascara, np.uint8), cv2.IMREAD_GRAYSCALE)
        if a is None or m is None:
            continue
        if m.shape != a.shape[:2]:
            m = cv2.resize(m, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_NEAREST)
        s = LADO / max(a.shape[:2])
        a = cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        m = cv2.resize((m > 0).astype(np.float32), (a.shape[1], a.shape[0]), interpolation=cv2.INTER_AREA)
        # las líneas de la máscara (15 px a 1600 px ≈ 4 px a 384) se engrosan a ~8 px: la red aprende la
        # "banda" de la estructura grande y no la grieta fina; luego la app saca la recta larga del centro.
        m = cv2.dilate((m > 0.3).astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
        datos.append(dict(id=d['id'], fecha=d.get('fecha') or '', img=cv2.cvtColor(a, cv2.COLOR_BGR2RGB), mask=m))
    # grupos por fecha (0 = las más antiguas)
    datos.sort(key=lambda t: (t['fecha'], t['id']))
    for i, t in enumerate(datos):
        t['grupo'] = i * GRUPOS // len(datos)
    return datos


def aumentar(a, m, S=RECORTE):
    """Aumentos pensados para frentes subterráneos: escala, recorte, espejo, luz de lámpara, polvo."""
    s = random.uniform(0.8, 1.25)
    a = cv2.resize(a, None, fx=s, fy=s, interpolation=cv2.INTER_LINEAR)
    m = cv2.resize(m, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_NEAREST)
    if min(a.shape[:2]) < S:
        py, px = max(0, S - a.shape[0]), max(0, S - a.shape[1])
        a = cv2.copyMakeBorder(a, 0, py, 0, px, cv2.BORDER_REFLECT)
        m = cv2.copyMakeBorder(m, 0, py, 0, px, cv2.BORDER_REFLECT)
    y, x = random.randint(0, a.shape[0] - S), random.randint(0, a.shape[1] - S)
    a, m = a[y:y + S, x:x + S], m[y:y + S, x:x + S]
    if random.random() < .5:  # espejo izquierda-derecha (no se rota: arriba/abajo importa en un frente)
        a, m = a[:, ::-1], m[:, ::-1]
    a = np.ascontiguousarray(a).astype(np.float32) / 255
    m = np.ascontiguousarray(m)
    if random.random() < .3:
        g = a.mean(2, keepdims=True); t = random.uniform(.2, .8); a = a * (1 - t) + g * t
    a = a * random.uniform(.5, 1.3) + random.uniform(-.08, .08)
    a = a * np.random.uniform(.9, 1.1, 3).astype(np.float32)
    if random.random() < .3:  # foco de lámpara
        yy, xx = np.mgrid[0:S, 0:S]; cy, cx = random.uniform(0, S), random.uniform(0, S); r = random.uniform(60, 200)
        a = a + random.uniform(.1, .5) * np.exp(-((yy - cy) ** 2 + (xx - cx) ** 2) / (2 * r * r))[..., None]
    if random.random() < .25:
        a = cv2.GaussianBlur(a, (0, 0), random.uniform(.5, 1.2))
    if random.random() < .3:
        a = a + np.random.normal(0, random.uniform(.01, .04), a.shape).astype(np.float32)
    return np.clip(a, 0, 1).transpose(2, 0, 1).astype(np.float32), m.astype(np.float32)


# ------------------------------------------------------------------ pérdida y métrica
def perdida(lo, m):
    bce = F.binary_cross_entropy_with_logits(lo, m, pos_weight=torch.tensor(5.0))
    p = torch.sigmoid(lo); i = (p * m).sum((1, 2, 3))
    d = 1 - (2 * i + 1) / (p.sum((1, 2, 3)) + m.sum((1, 2, 3)) + 1)
    return bce + d.mean()


def esqueleto(b):
    """Adelgaza una máscara binaria a líneas de 1 px (esqueleto morfológico, solo OpenCV)."""
    b = (b > 0).astype(np.uint8); sk = np.zeros_like(b)
    k = cv2.getStructuringElement(cv2.MORPH_CROSS, (3, 3))
    while b.any():
        e = cv2.erode(b, k)
        sk |= b - cv2.dilate(e, k)
        b = e
    return sk


def f1_esqueleto(pred, gt, tol=4):
    """F1 entre esqueletos con tolerancia de `tol` px (a 384 px de lado ≈ 5 cm en un frente de 5 m)."""
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * tol + 1, 2 * tol + 1))
    sp, sg = esqueleto(pred), esqueleto(gt)
    tp_p = (sp & cv2.dilate(sg, k)).sum(); tp_g = (sg & cv2.dilate(sp, k)).sum()
    P = tp_p / max(sp.sum(), 1); R = tp_g / max(sg.sum(), 1)
    return P, R, 2 * P * R / max(P + R, 1e-9)


def evaluar(net, datos, umbral=0.3):
    net.eval(); res = []
    with torch.no_grad():
        for t in datos:
            a = t['img']; h, w = a.shape[:2]
            H, W = (h + 15) // 16 * 16, (w + 15) // 16 * 16
            x = cv2.copyMakeBorder(a, 0, H - h, 0, W - w, cv2.BORDER_REFLECT).astype(np.float32) / 255
            p = torch.sigmoid(net(torch.from_numpy(x.transpose(2, 0, 1))[None]))[0, 0].numpy()[:h, :w]
            res.append(f1_esqueleto((p > umbral).astype(np.uint8), t['mask']))
    net.train(); congelar_bn(net)
    r = np.array(res).mean(0)
    return dict(P=round(float(r[0]), 3), R=round(float(r[1]), 3), F1=round(float(r[2]), 3))


# ------------------------------------------------------------------ modelo
def congelar_bn(net):
    """BatchNorm en modo evaluación: necesario si se parte de un .onnx (BN fundido) y útil con lotes chicos."""
    for mod in net.modules():
        if isinstance(mod, torch.nn.BatchNorm2d):
            mod.eval()


def cargar_red(pesos):
    if pesos.lower().endswith('.onnx'):
        from onnx_a_pt import convertir
        return convertir(pesos)
    net = TrazasNet(pre=False)
    net.load_state_dict(torch.load(pesos, map_location='cpu'))
    return net


def entrenar(net, tr, pasos, val=None, cada=250, salida='ft'):
    net.train(); congelar_bn(net)
    opt = torch.optim.AdamW([p for p in net.parameters() if p.requires_grad], LR, weight_decay=1e-4)
    sch = torch.optim.lr_scheduler.OneCycleLR(opt, LR, total_steps=pasos, pct_start=0.1)
    t0 = time.time()
    for paso in range(1, pasos + 1):
        lote = random.sample(tr, min(LOTE, len(tr)))
        xs, ms = zip(*(aumentar(t['img'], t['mask']) for t in lote))
        x = torch.from_numpy(np.stack(xs)); m = torch.from_numpy(np.stack(ms))[:, None]
        l = perdida(net(x), m); opt.zero_grad(); l.backward(); opt.step(); sch.step()
        if paso % 50 == 0:
            print(f'paso {paso}/{pasos}  error {l.item():.3f}  {time.time() - t0:.0f} s', flush=True)
        if paso % cada == 0 or paso == pasos:
            torch.save(net.state_dict(), f'{salida}.pt')
            if val:
                print('  EXAMEN (fotos no vistas):', evaluar(net, val), flush=True)
    return net


if __name__ == '__main__':
    if len(sys.argv) < 4 or sys.argv[1] not in ('cv', 'full'):
        print(__doc__); sys.exit(1)
    modo, carpeta, pesos = sys.argv[1:4]
    pasos = int(sys.argv[4]) if len(sys.argv) > 4 else (1500 if modo == 'cv' else 4000)
    salida = sys.argv[5] if len(sys.argv) > 5 else f'trazas_justa_{modo}'
    torch.set_num_threads(max(1, (os.cpu_count() or 4)))
    random.seed(0); np.random.seed(0); torch.manual_seed(0)
    datos = cargar_muestras(carpeta)
    print(f'{len(datos)} fotos útiles (sin repetidas y con líneas)')
    net = cargar_red(pesos)
    if modo == 'cv':
        val = [t for t in datos if t['grupo'] == 0]; tr = [t for t in datos if t['grupo'] != 0]
        print(f'entrena {len(tr)} · examen {len(val)} (fechas {val[0]["fecha"]} a {val[-1]["fecha"]})')
        print('ANTES del ajuste:', evaluar(net, val), flush=True)
        entrenar(net, tr, pasos, val, salida=salida)
    else:
        entrenar(net, datos, pasos, salida=salida)
    print('listo:', salida + '.pt', '→ exportar con: python exportar.py', salida + '.pt', salida + '.onnx')
