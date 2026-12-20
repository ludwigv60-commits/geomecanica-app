// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-94a539654e';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BlBNPrfS.js","./assets/centro-UOjPR__n.js","./assets/escena3d-BHqrAHgm.js","./assets/imagenes-zEpehwH0.js","./assets/imagenes3d-DSAq8jAb.js","./assets/index-BJ4eyajj.css","./assets/index-CQ6KuL4c.js","./assets/jszip.min-DfF06lK4.js","./assets/modelo-INYe4hAJ.js","./assets/modeloHoja-DWmTS-EQ.js","./assets/modeloPdf-DIXXRkgD.js","./assets/modeloXlsx-CHOFbPrG.js","./assets/nativo-PN0wz-h_.js","./assets/onedrive-5MWRrRHQ.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-B9jL1ql-.js","./assets/pdf-BOlMvFas.js","./assets/render3d-aIz-pKFV.js","./assets/vistas-BVfg5ei8.js","./assets/web-1Csyresx.js","./assets/web-CFM_QTbk.js","./assets/xlsx-XEe8XJS6.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
