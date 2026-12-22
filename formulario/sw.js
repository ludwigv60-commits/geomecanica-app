// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-624038992e';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-DVYGtjVv.js","./assets/cad-faPEYtWh.js","./assets/centro-BmeB8h9x.js","./assets/escena3d-DNUr0RjC.js","./assets/imagenes-CCUErED5.js","./assets/imagenes3d-pLKr6U-8.js","./assets/index-BJjDW3aw.js","./assets/index-bbO-RzRF.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-IpAMMp3a.js","./assets/modelo-D3llY9k9.js","./assets/modeloHoja-KpdQuR-Y.js","./assets/modeloPdf-d20C9VNf.js","./assets/modeloXlsx-BT-LjFbd.js","./assets/nativo-D9nDF1-Y.js","./assets/onedrive-2zlamCvn.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-CCruwJRU.js","./assets/pdf-5EOxY-Fb.js","./assets/render3d-aIz-pKFV.js","./assets/vg-Bayz-28p.js","./assets/vistas-T6go2GWv.js","./assets/web-DtxVx8NT.js","./assets/web-ZnO9vJjL.js","./assets/xlsx-WKRO-L36.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
