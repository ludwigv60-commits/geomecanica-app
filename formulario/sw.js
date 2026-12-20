// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-5740824fcb';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BHi1tnci.js","./assets/centro-CxYrgVME.js","./assets/escena3d-CKvDKVL0.js","./assets/imagenes-ByXAF1oE.js","./assets/imagenes3d-UcWtOV-a.js","./assets/index-C_L6SKXv.js","./assets/index-D-sqm89j.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-BnL0GnLd.js","./assets/modelo-BVLULCTN.js","./assets/modeloHoja-VG6lTe5k.js","./assets/modeloPdf-DBhk0FNW.js","./assets/modeloXlsx-SODZGp1g.js","./assets/nativo-DKdAx3wa.js","./assets/onedrive-CuVXCH1u.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-BX9xIcvr.js","./assets/pdf-BnGfBDJa.js","./assets/render3d-aIz-pKFV.js","./assets/vg-Di68n2AG.js","./assets/vistas-DLhcOy34.js","./assets/web-DCvDv4wK.js","./assets/web-DwjLwKHw.js","./assets/xlsx-D3ypY2bg.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
