/**
 * PUENTE LK · APK → GMAIL → CENTRO DE CONTROL LUDWIG JUSTA SUBTERRÁNEA
 * Corre gratis en TU cuenta Google. Cuando el celular tiene internet, el APK envía cada mapeo aquí;
 * este script se lo manda a tu propio Gmail (de ti para ti) y el Centro de Control lo lee y lo carga solo.
 * Nadie más recibe nada. Solo funciona con la clave secreta que va en la URL (?k=...).
 *
 * Instalación (una sola vez, 3 minutos):
 *  1. Entra a https://script.google.com con tu cuenta Google → "Nuevo proyecto". Pega TODO este archivo.
 *  2. Cambia CLAVE por una palabra secreta tuya (letras y números, sin espacios).
 *  3. Implementar → Nueva implementación → tipo "Aplicación web".
 *     Ejecutar como: "Yo". Quién tiene acceso: "Cualquier persona". → Implementar → Autorizar (acepta Gmail).
 *  4. Copia la URL que termina en /exec y agrégale ?k=TU_CLAVE  (ejemplo: https://script.google.com/macros/s/AKfy.../exec?k=justa2026)
 *  5. En el APK: ⚙️ Configuración → "URL del puente al Centro" → pega esa URL completa.
 *
 * ENVÍO A LA CARPETA DE ONEDRIVE DEL TRABAJO (botón "📤 Enviar" de la app), SIN CORREOS:
 *  - La app manda los archivos aquí y el puente los guarda en tu Google Drive, en la carpeta
 *    "LK Geomecanica - por pasar a OneDrive". El programa "LK Recibir" de tu laptop los baja cada pocos minutos
 *    a la carpeta de OneDrive (08 Geomecánica/MAPEOS LUDWIG), revisa que llegaron completos y recién ahí los borra
 *    del Drive. OneDrive los sube solo al SharePoint.
 *  - Si ya tenías el puente: pega este archivo encima, guarda y en Implementar → Gestionar implementaciones → ✏️ →
 *    Versión: "Nueva versión" → Implementar (la URL no cambia). Acepta el permiso nuevo de Google Drive.
 */
const CLAVE = 'CAMBIA_ESTA_CLAVE';
const PARTE = 300000;          // caracteres por correo (los mapeos con fotos se parten en varios correos del mismo hilo)
const ASUNTO = '[MAPEO-LK]';
const CARPETA_DRIVE = 'LK Geomecanica - por pasar a OneDrive';

function doPost(e) {
  try {
    if (!e || !e.parameter || e.parameter.k !== CLAVE) return salida({ ok: false, error: 'clave' });
    const texto = e.postData && e.postData.contents;
    const p = JSON.parse(texto);
    if (p && p.formato === 'carpeta-lk/1') return salida(aCarpeta(p));
    if (!p || p.formato !== 'mapeos-geomecanica/1' || !Array.isArray(p.reportes)) return salida({ ok: false, error: 'formato' });
    const r = p.reportes[0] || {};
    // base64 para que ningún salto de línea ni acento se dañe en el correo
    const b64 = Utilities.base64Encode(texto, Utilities.Charset.UTF_8);
    const id = Utilities.getUuid().slice(0, 8);
    const n = Math.ceil(b64.length / PARTE);
    const yo = Session.getEffectiveUser().getEmail();
    const asunto = `${ASUNTO} ${id} · ${r.labor || 'labor'} ${r.desde || ''} ${r.fecha || ''}`.trim();
    for (let i = 0; i < n; i++) {
      const cuerpo = `MAPEO-LK|${id}|${i + 1}|${n}\n` + b64.slice(i * PARTE, (i + 1) * PARTE);
      GmailApp.sendEmail(yo, asunto, cuerpo);
    }
    return salida({ ok: true, id: id, partes: n });
  } catch (err) {
    return salida({ ok: false, error: String(err) });
  }
}

/** Archivos para la carpeta de OneDrive del trabajo: se guardan en el Drive hasta que la laptop los baje. */
function aCarpeta(p) {
  if (!Array.isArray(p.archivos) || !p.archivos.length) return { ok: false, error: 'sin archivos' };
  const carpeta = limpio(p.carpeta) || 'MAPEOS LUDWIG';
  const dir = carpetaDrive();
  const n = p.archivos.map(function (a) {
    const f = dir.createFile(Utilities.newBlob(Utilities.base64Decode(a.b64), a.tipo || 'application/octet-stream', limpio(a.nombre) || 'archivo'));
    f.setDescription(JSON.stringify({ carpeta: carpeta, titulo: String(p.titulo || ''), tam: f.getSize() }));
    return f;
  }).length;
  return { ok: true, archivos: n };
}
function limpio(t) { return String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\.\.+/g, '.').trim().slice(0, 150); }
function carpetaDrive() {
  const it = DriveApp.getFoldersByName(CARPETA_DRIVE);
  return it.hasNext() ? it.next() : DriveApp.createFolder(CARPETA_DRIVE);
}
/** Solo archivos que están en la carpeta del puente (nunca otro archivo del Drive). */
function archivoDelPuente(id) {
  const f = DriveApp.getFileById(id), ps = f.getParents(), dir = carpetaDrive().getId();
  while (ps.hasNext()) if (ps.next().getId() === dir) return f;
  throw new Error('no es del puente');
}

/** Para probar en el navegador que la URL está bien: abre la URL /exec?k=TU_CLAVE y debe decir {"ok":true,"puente":"LK"}. */
// Con ?accion=… lo usa el programa LK Recibir de la laptop: pendientes (lista), archivo (contenido) y hecho (borra).
function doGet(e) {
  const q = (e && e.parameter) || {};
  if (q.k !== CLAVE) return salida({ ok: false, error: 'clave' });
  try {
    if (q.accion === 'pendientes') {
      const out = [], it = carpetaDrive().getFiles();
      while (it.hasNext()) {
        const f = it.next(); let d = {};
        try { d = JSON.parse(f.getDescription() || '{}'); } catch (x) { d = {}; }
        out.push({ id: f.getId(), nombre: f.getName(), carpeta: d.carpeta || 'MAPEOS LUDWIG', tam: f.getSize(), fecha: f.getDateCreated().toISOString() });
      }
      return salida({ ok: true, archivos: out });
    }
    // texto base64 puro (no JSON): así PowerShell no tiene que leer un JSON de varios MB
    if (q.accion === 'archivo') return ContentService.createTextOutput(Utilities.base64Encode(archivoDelPuente(q.id).getBlob().getBytes())).setMimeType(ContentService.MimeType.TEXT);
    if (q.accion === 'hecho') { archivoDelPuente(q.id).setTrashed(true); return salida({ ok: true }); }
    return salida({ ok: true, puente: 'LK', carpetas: true });
  } catch (err) { return salida({ ok: false, error: String(err) }); }
}

function salida(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
