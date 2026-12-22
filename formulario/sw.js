// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-1f2d6a56f8';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-r8XOF8RI.js","./assets/cad-BBMmx87h.js","./assets/centro-BDqVazIY.js","./assets/escena3d-Ch3w5awa.js","./assets/imagenes-C-H3lkmM.js","./assets/imagenes3d-CKXXhcdh.js","./assets/index-CgGD4WmH.js","./assets/index-bbO-RzRF.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-DMEO0sO3.js","./assets/modelo-Cfkl_mTJ.js","./assets/modeloHoja-DjLobzsv.js","./assets/modeloPdf-DqoTLXgN.js","./assets/modeloXlsx-CbzsIAy_.js","./assets/nativo-DrvExOKi.js","./assets/onedrive-COziwKN9.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-D9xYMnqu.js","./assets/pdf-COsfo3pq.js","./assets/render3d-aIz-pKFV.js","./assets/vg-BKLxCVmo.js","./assets/vistas-CQzOOEKY.js","./assets/web-CfxK2Ro3.js","./assets/web-kGaFErkG.js","./assets/xlsx-XKnlwUHC.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
