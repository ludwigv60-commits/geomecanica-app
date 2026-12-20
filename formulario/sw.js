// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-efde1e8d84';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-B4ZXr1ig.js","./assets/centro-CH4ZdKeo.js","./assets/escena3d-p7LBhgqG.js","./assets/imagenes-CF-L4RSz.js","./assets/imagenes3d-BsbxQgUD.js","./assets/index-D-sqm89j.css","./assets/index-rb_ZiMLd.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-BFoMQTYh.js","./assets/modelo-5nBUkEFT.js","./assets/modeloHoja-COcFSHJ1.js","./assets/modeloPdf-CMs30Qgk.js","./assets/modeloXlsx-Cjdxq0nU.js","./assets/nativo-DJ9SEWfr.js","./assets/onedrive-D-0CX7gC.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-5GQNGIyo.js","./assets/pdf-C9sMke9g.js","./assets/render3d-aIz-pKFV.js","./assets/vg-BET7BMrM.js","./assets/vistas-Czh2-2G8.js","./assets/web-B4p58UZH.js","./assets/web-DjYrS08T.js","./assets/xlsx-ZU8xZqu0.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
