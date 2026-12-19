"""Convierte un modelo de trazas .onnx (exportado con exportar.py) de vuelta a pesos PyTorch (.pt).

Sirve para seguir entrenando desde trazas.onnx (modelo público de la app) o trazas_justa.onnx
(modelo ajustado con las fotos de Justa) cuando ya no se tiene el .pt original.

Al exportar a ONNX, PyTorch "funde" cada BatchNorm dentro de la convolución anterior. Aquí se
deshace así: la convolución recibe los pesos fundidos y el BatchNorm queda como identidad + sesgo
(gamma=1, media=0, varianza=1-eps). En modo evaluación el resultado es idéntico al .onnx; para
re-entrenar hay que mantener los BatchNorm congelados (ft_trazas.py lo hace solo).

Uso:  python onnx_a_pt.py trazas_justa.onnx trazas_justa.pt
"""
import sys
import numpy as np
import onnx
from onnx import numpy_helper
import torch
from modelo import TrazasNet


def convertir(ruta_onnx, ruta_pt=None, verificar=True):
    m = onnx.load(ruta_onnx)
    ini = {i.name: numpy_helper.to_array(i) for i in m.graph.initializer}
    net = TrazasNet(pre=False).eval()
    sd = net.state_dict()
    mods = dict(net.named_modules())

    # Pesos que el .onnx guarda con su nombre original (n.<nombre>): capas sin BatchNorm (SE, salida)
    nuevos = {}
    for k, v in ini.items():
        if k.startswith('n.') and k[2:] in sd:
            nuevos[k[2:]] = torch.from_numpy(v.copy())

    # Convoluciones fundidas: se reconocen por el nombre del nodo, p. ej. /n/e1/e1.0/e1.0.0/Conv
    for nodo in m.graph.node:
        if nodo.op_type != 'Conv':
            continue
        w_nombre = nodo.input[1]
        if w_nombre.startswith('n.'):
            continue  # ya cargada por nombre
        partes = [p for p in nodo.name.split('/') if p][:-1]  # quita 'Conv'
        if not partes or partes[0] != 'n':
            raise RuntimeError(f'nodo inesperado {nodo.name}')
        # cada componente repite el nombre del padre: e1/e1.1/block/block.0/block.0.0 -> e1.1.block.0.0
        segs, prev = [], None
        for p in partes[1:]:
            if prev is not None and p.startswith(prev + '.'):
                segs.append(p[len(prev) + 1:])
            else:
                segs.append(p)
            prev = p
        ruta = '.'.join(segs)
        conv = mods.get(ruta)
        if not isinstance(conv, torch.nn.Conv2d):
            raise RuntimeError(f'no encuentro la convolución {ruta} ({nodo.name})')
        W = torch.from_numpy(ini[w_nombre].copy())
        b = torch.from_numpy(ini[nodo.input[2]].copy()) if len(nodo.input) > 2 else torch.zeros(W.shape[0])
        nuevos[ruta + '.weight'] = W
        # el BatchNorm que sigue a esta convolución es el módulo hermano con índice +1
        base, idx = ruta.rsplit('.', 1)
        bn_ruta = f'{base}.{int(idx) + 1}'
        bn = mods.get(bn_ruta)
        if isinstance(bn, torch.nn.BatchNorm2d):
            nuevos[bn_ruta + '.weight'] = torch.ones_like(b)
            nuevos[bn_ruta + '.bias'] = b
            nuevos[bn_ruta + '.running_mean'] = torch.zeros_like(b)
            nuevos[bn_ruta + '.running_var'] = torch.full_like(b, 1 - bn.eps)
        elif conv.bias is not None:
            nuevos[ruta + '.bias'] = b
        else:
            raise RuntimeError(f'{ruta}: sesgo sin BatchNorm')

    faltan = [k for k in sd if k not in nuevos and not k.endswith('num_batches_tracked')]
    if faltan:
        raise RuntimeError(f'faltan {len(faltan)} pesos, p. ej. {faltan[:5]}')
    net.load_state_dict(nuevos, strict=False)

    if verificar:
        import onnxruntime as ort
        x = np.random.rand(1, 3, 256, 320).astype(np.float32)
        ref = ort.InferenceSession(ruta_onnx, providers=['CPUExecutionProvider']).run(None, {'img': x})[0]
        with torch.no_grad():
            out = torch.sigmoid(net(torch.from_numpy(x))).numpy()
        dif = float(np.abs(out - ref).max())
        print(f'diferencia máxima con el .onnx: {dif:.2e}')
        if dif > 1e-3:
            raise RuntimeError('la conversión no reproduce el .onnx')
    if ruta_pt:
        torch.save(net.state_dict(), ruta_pt)
        print('guardado', ruta_pt)
    return net


if __name__ == '__main__':
    if len(sys.argv) < 3:
        print(__doc__); sys.exit(1)
    convertir(sys.argv[1], sys.argv[2])
