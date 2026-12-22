// Funciona sin señal: al abrir la app con señal se guarda TODO en el celular (lista generada al compilar).
const CACHE = 'geomecanica-66896bde63';
const ARCHIVOS = ["./","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/bdGeo-Cyp13RJ0.js","./assets/cad-DwDM0Qj6.js","./assets/centro-BnAxqp9M.js","./assets/escena3d-LGtwpnP3.js","./assets/imagenes-CyO6Thag.js","./assets/imagenes3d-BaWcTLv0.js","./assets/index-bbO-RzRF.css","./assets/index-gxNk78GR.js","./assets/jszip.min-DfF06lK4.js","./assets/labores-8zqEFzRr.js","./assets/modelo-sNnW8Vjg.js","./assets/modeloHoja-DnyjfIro.js","./assets/modeloPdf-CPUNgG14.js","./assets/modeloXlsx-BK_4oAS8.js","./assets/nativo-DlmY0D_Q.js","./assets/onedrive-DkAltpln.js","./assets/ort-wasm-simd-threaded-DDx2apAW.wasm","./assets/ort.wasm.bundle.min-CfTt_KA_.js","./assets/paquete-D3rfgqQN.js","./assets/pdf-BYtGg9Y7.js","./assets/render3d-aIz-pKFV.js","./assets/vg-ClTOVE_5.js","./assets/vistas-CDjePDbZ.js","./assets/web-BEXuCtaI.js","./assets/web-DGmgs_U2.js","./assets/xlsx-C9LzsFZF.js","./assets/xlsxSimple-DIuB1m-r.js","./icon-192.png","./icon-512.png","./index.html","./logo-lk-completo.png","./logo-lk.png","./manifest.webmanifest","./modelos/labor.onnx","./modelos/trazas.onnx","./modelos/zona.onnx","./plantilla/formato.pdf","./plantilla/formato.xlsx"];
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
