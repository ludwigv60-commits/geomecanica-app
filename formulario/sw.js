// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-b022260e21';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-DaN9QUxy.js","./assets/centro-BYq4XRDb.js","./assets/escena3d-ByJtR6Ld.js","./assets/imagenes-Dp8b-3xh.js","./assets/imagenes3d-B6V2BN8b.js","./assets/index-D2GznfaS.js","./assets/index-bbO-RzRF.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-CPy15UXo.js","./assets/modelo-DNuLz90Z.js","./assets/modeloHoja-DJ2GkxUG.js","./assets/modeloPdf-DYUh-ajT.js","./assets/modeloXlsx-Bzi3gXpl.js","./assets/nativo-Cm82YbET.js","./assets/onedrive-Bre05aTi.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-K2rYL7L_.js","./assets/pdf-BKlcOQuW.js","./assets/render3d-aIz-pKFV.js","./assets/vg-C5CpkRii.js","./assets/vistas-DytUDVlt.js","./assets/web-DkuvOLOx.js","./assets/web-tlW4hXPy.js","./assets/xlsx-BudPI1wq.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
