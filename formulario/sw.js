// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-fc316e60b0';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-PKe6y1VO.js","./assets/centro-ChHPSInE.js","./assets/escena3d-C7z92NAA.js","./assets/imagenes-C0hCFltH.js","./assets/imagenes3d-B3dqdWl5.js","./assets/index-BEzHYILc.js","./assets/index-DlR63YmM.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-DzayHDNM.js","./assets/modelo-Dco5GXFz.js","./assets/modeloHoja-DZNjmM17.js","./assets/modeloPdf-B9SPc2FY.js","./assets/modeloXlsx-07YleEze.js","./assets/nativo-BDZDWlRV.js","./assets/onedrive-BZKWXnSi.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-DQRACAx2.js","./assets/pdf-sf7JaQFu.js","./assets/render3d-aIz-pKFV.js","./assets/vg-C5xH2koc.js","./assets/vistas-DYwiguGg.js","./assets/web-CMtv8g0H.js","./assets/web-CY0deklm.js","./assets/xlsx-PYiNZ7n-.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
