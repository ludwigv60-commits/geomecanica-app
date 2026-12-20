// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-af62a9e6fc';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-CVUcvN5G.js","./assets/centro-DbFs468q.js","./assets/escena3d-D-RfemZy.js","./assets/imagenes-DwPkqBx_.js","./assets/imagenes3d-D0_0250g.js","./assets/index-Cx_O0CYq.js","./assets/index-D-sqm89j.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-1l1E9w5u.js","./assets/modelo-D-yWqHZ3.js","./assets/modeloHoja-pU1mW2gv.js","./assets/modeloPdf-BSaCVaw6.js","./assets/modeloXlsx-DSBOJ_vG.js","./assets/nativo-Ds95iYlt.js","./assets/onedrive-CgKvS_PY.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-Ati_JHvx.js","./assets/pdf-IeIl8RzV.js","./assets/render3d-aIz-pKFV.js","./assets/vg-DFIldDoU.js","./assets/vistas-Bn4tRMrr.js","./assets/web-BdRX-8nc.js","./assets/web-pJF45uAi.js","./assets/xlsx-B0G9cSLD.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
