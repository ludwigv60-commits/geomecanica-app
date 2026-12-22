// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-53544f37e8';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BNPjld6n.js","./assets/cad-wMLqBGs2.js","./assets/centro-CEJbKBvl.js","./assets/escena3d-ChgqT1Gl.js","./assets/imagenes-DeQwxl-A.js","./assets/imagenes3d-CRlo3Jio.js","./assets/index-OGWUkuj7.js","./assets/index-bbO-RzRF.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-BZ4-aV33.js","./assets/modelo-Dnw_iFID.js","./assets/modeloHoja-BRY4M6hH.js","./assets/modeloPdf-Cj5_PnPA.js","./assets/modeloXlsx-BZ_Dz5Nd.js","./assets/nativo-CnjbKj8S.js","./assets/onedrive-BrBmVk-2.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-o0lEUHK9.js","./assets/pdf-D0M1X53W.js","./assets/render3d-aIz-pKFV.js","./assets/vg-BIkq-skK.js","./assets/vistas-DxO-x2HI.js","./assets/web-CxzoyXIy.js","./assets/web-TtohKx3m.js","./assets/xlsx-DYdg_kLJ.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
