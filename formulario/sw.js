// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-537fbdb7ed';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/centro-C0NceLoR.js","./assets/escena3d-CKaOgKJ_.js","./assets/imagenes-C0me-MyF.js","./assets/imagenes3d-BtfUxI4B.js","./assets/index-CWpbx_-3.js","./assets/index-D6MzfCW9.css","./assets/jszip.min-DfF06lK4.js","./assets/modelo-CWE_8-0y.js","./assets/modeloHoja-Cin64akM.js","./assets/modeloPdf-B9J6ZoUt.js","./assets/modeloXlsx-D04QzX8t.js","./assets/nativo-Dy0SSl0-.js","./assets/onedrive-BEEWEcRD.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-NCROM2OV.js","./assets/pdf-NAqNaCMC.js","./assets/render3d-aIz-pKFV.js","./assets/vistas-QqSK-mGL.js","./assets/web-s92BvBtf.js","./assets/web-uhnle3ta.js","./assets/xlsx-CT24ic8l.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
