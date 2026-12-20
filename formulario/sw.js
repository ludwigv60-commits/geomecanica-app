// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-62928f179b';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-COLjhypF.js","./assets/centro-DrjwZlMk.js","./assets/escena3d-Wfap5fXp.js","./assets/imagenes-Da72H8Ee.js","./assets/imagenes3d-CwDKBCBZ.js","./assets/index-D-sqm89j.css","./assets/index-D2WKcNOe.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-BMSuVu8q.js","./assets/modelo-DzgCEHPj.js","./assets/modeloHoja-DAQpldr2.js","./assets/modeloPdf-nRjsC47k.js","./assets/modeloXlsx-DtsS6Vvk.js","./assets/nativo-C-pDqlvt.js","./assets/onedrive-DVqbJEB4.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-D9Uhv-2d.js","./assets/pdf-CDvPR26o.js","./assets/render3d-aIz-pKFV.js","./assets/vg-CZrSsuVt.js","./assets/vistas-BkSF9Xno.js","./assets/web-BqlWpub3.js","./assets/web-DSFGN4vf.js","./assets/xlsx-BPq7FA7v.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
