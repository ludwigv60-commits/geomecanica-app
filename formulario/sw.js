// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-e1218c9682';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-PE5x-3Fy.js","./assets/cad-DGwXwBtM.js","./assets/centro-C1QiBcRi.js","./assets/escena3d-CnoVAKo0.js","./assets/imagenes-CixTOweD.js","./assets/imagenes3d-BQexUXIE.js","./assets/index-bbO-RzRF.css","./assets/index-mEnDSXjT.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-DS0gFQlj.js","./assets/modelo-BJN2Bcj1.js","./assets/modeloHoja-CGrCOaa4.js","./assets/modeloPdf-CoPyXqL8.js","./assets/modeloXlsx-Ddq-kDRG.js","./assets/nativo-DmUigliD.js","./assets/onedrive-CC23mpR4.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-Ka6b7sts.js","./assets/pdf-BaT6V0Kd.js","./assets/render3d-aIz-pKFV.js","./assets/vg-DdHOOwzm.js","./assets/vistas-hrJgRJNG.js","./assets/web-BT1x7_tm.js","./assets/web-wHYI-yP9.js","./assets/xlsx-D9fNVErI.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
