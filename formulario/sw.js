// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-066b739b13';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-D6PPzRkJ.js","./assets/cad-Dik2kk9F.js","./assets/centro-DNxXczVE.js","./assets/escena3d-Dd9jUbbk.js","./assets/imagenes-Dpv5eh9q.js","./assets/imagenes3d-Vp_vlcZ4.js","./assets/index-D5XLts1f.js","./assets/index-bbO-RzRF.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-CHECC0QO.js","./assets/modelo-Bed_rlTZ.js","./assets/modeloHoja-C4qXv9lo.js","./assets/modeloPdf-DfU5O_25.js","./assets/modeloXlsx-DZAVorVa.js","./assets/nativo-B4Rv1ktO.js","./assets/onedrive-Bo4sBOyz.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-COc_6r7q.js","./assets/pdf-CT3PNkeQ.js","./assets/render3d-aIz-pKFV.js","./assets/vg-Ba6u2x7-.js","./assets/vistas-D9Nz4ef2.js","./assets/web-BzDgEtNB.js","./assets/web-DfJgUDBL.js","./assets/xlsx-Dh90F2aj.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
