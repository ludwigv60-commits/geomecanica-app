// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-0c7d00b929';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-BDKrw1mM.js","./assets/centro-ClU60CJ-.js","./assets/escena3d-mvWFYo7t.js","./assets/imagenes-BK1I8NpE.js","./assets/imagenes3d-CkzYM_7S.js","./assets/index-DACXTfRd.js","./assets/index-DlR63YmM.css","./assets/jszip.min-DfF06lK4.js","./assets/labores-CWxVkP6s.js","./assets/modelo-CzOBy0FN.js","./assets/modeloHoja-BpsC-6F-.js","./assets/modeloPdf-CsYZ3bpD.js","./assets/modeloXlsx-Ds8W0rJp.js","./assets/nativo-DADJWhBZ.js","./assets/onedrive-BocyTwRy.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-BrFb46mK.js","./assets/pdf-D2LcndJp.js","./assets/render3d-aIz-pKFV.js","./assets/vg-DaidEsqR.js","./assets/vistas-UcnC_917.js","./assets/web-DA6yIo52.js","./assets/web-DhvuKUl-.js","./assets/xlsx-Cg6QFgpy.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
