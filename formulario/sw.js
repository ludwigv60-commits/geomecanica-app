// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-c5d5ead66c';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BbQTMQqZ.js","./assets/centro-DQqtxpwY.js","./assets/escena3d-DUCoR3Cc.js","./assets/imagenes-WIMb-_D5.js","./assets/imagenes3d-CIclg1n1.js","./assets/index-Bz1Fdqm6.js","./assets/index-D-sqm89j.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-yeaW3faW.js","./assets/modelo-BrxdoZdD.js","./assets/modeloHoja-BbSMC4nn.js","./assets/modeloPdf-Ms_RjAD3.js","./assets/modeloXlsx-BNQegG3W.js","./assets/nativo-Bx5xxzBR.js","./assets/onedrive-CCYBcfEN.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-Cm28-yv7.js","./assets/pdf-BKtUM6YO.js","./assets/render3d-aIz-pKFV.js","./assets/vg-BeBB4IjI.js","./assets/vistas-D5Pdp_zT.js","./assets/web-BmDHtPt4.js","./assets/web-CVWHo1uX.js","./assets/xlsx-CLdAAfYi.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
