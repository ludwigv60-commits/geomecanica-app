// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-9dadc271ee';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-DHXytp0Q.js","./assets/centro-DiSBZ0lZ.js","./assets/escena3d-D8bZIPet.js","./assets/imagenes-cqtPqtRn.js","./assets/imagenes3d-Dybtk6xl.js","./assets/index-BN_GwUfG.css","./assets/index-IfkigRJy.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-DUU6W2Wg.js","./assets/modelo-BFZ3aGaS.js","./assets/modeloHoja-CFsctRH-.js","./assets/modeloPdf-CMZ4hezO.js","./assets/modeloXlsx-CzZO9XWd.js","./assets/nativo-BRIL0ZOz.js","./assets/onedrive-649f1AXW.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-qd-ylEsN.js","./assets/pdf-D_GjlY0c.js","./assets/render3d-aIz-pKFV.js","./assets/vg-CoBIJuHQ.js","./assets/vistas-b0K4WgBS.js","./assets/web-BMxnZk2H.js","./assets/web-D7cDoYbr.js","./assets/xlsx-CoHl1XfU.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))); });
// Se conserva también la versión anterior: una pantalla abierta antes de actualizar todavía pide sus archivos
// (PDF, Excel) y, si se borraran, la descarga fallaría hasta reabrir la app.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => {
  const viejas = ks.filter(k => k.startsWith('geomecanica-') && k !== CACHE);
  return Promise.all(viejas.slice(0, -1).map(k => caches.delete(k)));
}).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // Primero la red (para recibir actualizaciones); sin señal o si el archivo ya no existe en el servidor, lo guardado.
  const guardado = () => caches.match(e.request, { ignoreSearch: true });
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; }
    return guardado().then(g => g || r);
  }).catch(() => guardado().then(r => r || caches.match('./index.html'))));
});
