// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-64ea1be53e';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BRzirjde.js","./assets/centro-C1S6yOId.js","./assets/escena3d-0DTu34H0.js","./assets/imagenes-CVnhIFTb.js","./assets/imagenes3d-BQD4mOQp.js","./assets/index-D-sqm89j.css","./assets/index-D0DZeUq8.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-DUpelQsK.js","./assets/modelo-sHfZK2kY.js","./assets/modeloHoja-DFtFP7Z2.js","./assets/modeloPdf-f-mq5AE1.js","./assets/modeloXlsx-UKS-U2bU.js","./assets/nativo-BMZD7rQl.js","./assets/onedrive-B5-DJYNO.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-BfYI-vBk.js","./assets/pdf-C9uCFZGt.js","./assets/render3d-aIz-pKFV.js","./assets/vg-DCWLDCY2.js","./assets/vistas-C9o4IswN.js","./assets/web-BryQnLHS.js","./assets/web-DWXTNd5X.js","./assets/xlsx-kFr65IOx.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
