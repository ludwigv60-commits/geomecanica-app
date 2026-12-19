// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-6118fb00e8';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/centro-CDuYmvq9.js","./assets/escena3d-kHwY24m9.js","./assets/imagenes-BZBSm5rx.js","./assets/imagenes3d-4eZbKvNY.js","./assets/index-D6MzfCW9.css","./assets/index-DDnqAwUv.js","./assets/jszip.min-DfF06lK4.js","./assets/modelo-nHEjW-q9.js","./assets/modeloHoja-C8uELcDy.js","./assets/modeloPdf-xmfErLbY.js","./assets/modeloXlsx-Dj90EEJJ.js","./assets/nativo-DV_CSr6P.js","./assets/onedrive-Dcc10ZY7.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-BZ078QJm.js","./assets/pdf-BLxva982.js","./assets/render3d-aIz-pKFV.js","./assets/vistas-Ckxwe1PP.js","./assets/web-Ca22xXdp.js","./assets/web-bxPTUFBW.js","./assets/xlsx-BcPYMoYo.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
