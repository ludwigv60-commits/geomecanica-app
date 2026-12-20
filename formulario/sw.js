// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-5743f14c85';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BGFAQhxQ.js","./assets/centro-VVWt_RHu.js","./assets/escena3d-B3jKiJj4.js","./assets/imagenes-1rWR1paA.js","./assets/imagenes3d-CDfA2gf0.js","./assets/index-D-sqm89j.css","./assets/index-uJleC9mj.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-BBCYox75.js","./assets/modelo-B3lZhJx3.js","./assets/modeloHoja-D7K6MQWX.js","./assets/modeloPdf-BjL8CaKu.js","./assets/modeloXlsx-B24rMQmF.js","./assets/nativo-m7wBbp_p.js","./assets/onedrive-BOO8fqfS.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-Bi5WUbxU.js","./assets/pdf-DexCmJl0.js","./assets/render3d-aIz-pKFV.js","./assets/vg-C4cxu_7S.js","./assets/vistas-2kJE37Eg.js","./assets/web-B-VRSexc.js","./assets/web-BvsAHrWD.js","./assets/xlsx-BmcQjuA8.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
