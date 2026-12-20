// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-5a8bd22f53';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-Dkm7iD3z.js","./assets/centro-DYQ7Uiul.js","./assets/escena3d-KhkAPkkI.js","./assets/imagenes-C4WdC_0N.js","./assets/imagenes3d-CdzkXi_Y.js","./assets/index-BJ4eyajj.css","./assets/index-Df87uN1y.js","./assets/jszip.min-DfF06lK4.js","./assets/modelo-D5iuNGcP.js","./assets/modeloHoja-DBXYikSI.js","./assets/modeloPdf-BRzCoiq4.js","./assets/modeloXlsx-n69RkHAv.js","./assets/nativo-20pn3BDp.js","./assets/onedrive-DC4tU72W.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-DQ0CfeQ1.js","./assets/pdf-CvROqau6.js","./assets/render3d-aIz-pKFV.js","./assets/vistas-YHonhPdS.js","./assets/web-BDztdXI6.js","./assets/web-CMQy2hi0.js","./assets/xlsx-PMi2tPBm.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
