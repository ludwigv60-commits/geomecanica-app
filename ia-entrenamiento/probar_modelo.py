"""Prueba un modelo de trazas (.onnx) con fotos: guarda cada foto con el mapa de la IA encima (magenta).

Uso:  python probar_modelo.py trazas_justa.onnx carpeta_fotos carpeta_salida
Analiza a 384 px de lado mayor, igual que la app. Necesita: onnxruntime, opencv-python, numpy.
"""
import glob, os, sys
import numpy as np, cv2, onnxruntime as ort

LADO = 384


def mapa(ses, img_bgr):
    h, w = img_bgr.shape[:2]; s = LADO / max(h, w)
    a = cv2.resize(img_bgr, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA)
    hh, ww = a.shape[:2]; H, W = (hh + 15) // 16 * 16, (ww + 15) // 16 * 16
    x = cv2.copyMakeBorder(a, 0, H - hh, 0, W - ww, cv2.BORDER_REFLECT)
    x = cv2.cvtColor(x, cv2.COLOR_BGR2RGB).astype(np.float32).transpose(2, 0, 1)[None] / 255
    p = ses.run(None, {'img': x})[0][0, 0][:hh, :ww]
    return cv2.resize(p, (w, h), interpolation=cv2.INTER_LINEAR)


if __name__ == '__main__':
    if len(sys.argv) < 4:
        print(__doc__); sys.exit(1)
    modelo, entrada, salida = sys.argv[1:4]
    os.makedirs(salida, exist_ok=True)
    ses = ort.InferenceSession(modelo, providers=['CPUExecutionProvider'])
    fotos = [f for f in sorted(glob.glob(os.path.join(entrada, '*'))) if f.lower().endswith(('.jpg', '.jpeg', '.png'))]
    for f in fotos:
        img = cv2.imdecode(np.fromfile(f, np.uint8), cv2.IMREAD_COLOR)
        if img is None:
            continue
        p = mapa(ses, img)
        capa = img.copy(); capa[p > 0.3] = (255, 0, 255)
        vis = cv2.addWeighted(img, 0.55, capa, 0.45, 0)
        nombre = os.path.join(salida, os.path.splitext(os.path.basename(f))[0] + '_ia.jpg')
        cv2.imencode('.jpg', vis, [cv2.IMWRITE_JPEG_QUALITY, 88])[1].tofile(nombre)
        print('ok', nombre)
