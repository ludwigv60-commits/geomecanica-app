// Envío automático a la carpeta de OneDrive/SharePoint del trabajo (08 Geomecánica/MAPEOS LUDWIG), con un toque:
// la app manda los archivos al puente de la cuenta Google (el mismo del Centro); el puente los reenvía como adjuntos
// al correo del trabajo y un flujo de Power Automate de esa cuenta los guarda en la carpeta. El celular no pide
// permisos ni abre menús. Los archivos van tal cual (sin volver a comprimir las fotos).
export const CARPETA_DEFECTO = 'MAPEOS LUDWIG';
/** Máximo por correo (archivos sin codificar): Gmail acepta 25 MB de adjuntos y la codificación agrega ~33 %. */
export const LOTE = 14 * 1048576;
export interface ArchivoEnvio { datos: Uint8Array; nombre: string; tipo: string }

function base64(d: Uint8Array): string {
  let s = '';
  for (let i = 0; i < d.length; i += 0x8000) s += String.fromCharCode(...d.subarray(i, i + 0x8000));
  return btoa(s);
}
/** Reparte los archivos en correos de hasta LOTE bytes (un archivo más grande va solo en su correo). */
export function lotes(archivos: ArchivoEnvio[], max = LOTE): ArchivoEnvio[][] {
  const out: ArchivoEnvio[][] = []; let cur: ArchivoEnvio[] = [], tam = 0;
  for (const a of archivos) {
    if (cur.length && tam + a.datos.length > max) { out.push(cur); cur = []; tam = 0; }
    cur.push(a); tam += a.datos.length;
  }
  if (cur.length) out.push(cur);
  return out;
}
export class PuenteAntiguo extends Error { constructor() { super('El puente de Google todavía no tiene la función de enviar a OneDrive (hay que actualizarlo una vez).'); } }

/** Falló a medio camino: `faltan` son las partes que no salieron (las anteriores ya están en camino). */
export class EnvioIncompleto extends Error { constructor(msg: string, public faltan: ArchivoEnvio[][], public total: number) { super(msg); } }

/** Envía todo. Devuelve cuántos correos salieron. Lanza PuenteAntiguo si el script del puente no es la versión nueva
 *  y EnvioIncompleto (con lo que falta) si se corta la señal; reintentar con `grupos` = lo que faltó. */
export async function enviarACarpeta(url: string, carpeta: string, titulo: string, archivos: ArchivoEnvio[], avance?: (t: string) => void, grupos = lotes(archivos)): Promise<number> {
  for (const [i, g] of grupos.entries()) {
    try { await enviarParte(url, carpeta, titulo, g, i, grupos.length, avance); }
    catch (e) {
      if (e instanceof PuenteAntiguo) throw e;
      // un reintento automático por parte (cortes breves de wifi en interior mina)
      try { await new Promise(r => setTimeout(r, 3000)); await enviarParte(url, carpeta, titulo, g, i, grupos.length, avance); }
      catch (e2) { if (e2 instanceof PuenteAntiguo) throw e2; throw new EnvioIncompleto((e2 as Error).message, grupos.slice(i), grupos.length); }
    }
  }
  return grupos.length;
}

async function enviarParte(url: string, carpeta: string, titulo: string, g: ArchivoEnvio[], i: number, n: number, avance?: (t: string) => void) {
  {
    avance?.(`Enviando ${n > 1 ? `parte ${i + 1} de ${n} ` : ''}(${(g.reduce((s, a) => s + a.datos.length, 0) / 1048576).toFixed(1)} MB)…`);
    const cuerpo = JSON.stringify({ formato: 'carpeta-lk/1', carpeta: carpeta || CARPETA_DEFECTO, titulo, parte: i + 1, partes: n, archivos: g.map(a => ({ nombre: a.nombre, tipo: a.tipo, b64: base64(a.datos) })) });
    let t = '', ok = false;
    try { const r = await fetch(url.trim(), { method: 'POST', body: cuerpo, redirect: 'follow' }); t = await r.text(); ok = r.ok; }
    catch (e) { throw new Error(`sin conexión con Google (${(e as Error).message}). Revise el wifi o la señal.`); }
    let j: { ok?: boolean; error?: string } = {};
    try { j = JSON.parse(t); } catch { throw new Error('Google no respondió como el puente. Revise la URL del puente en ⚙️.'); }
    if (j.error === 'formato') throw new PuenteAntiguo();
    if (j.error === 'clave') throw new Error('la clave (?k=…) de la URL del puente no coincide con la del script.');
    if (j.error === 'correo') throw new Error('falta poner el correo del trabajo en el script del puente (CORREO_TRABAJO).');
    if (!ok || !j.ok) throw new Error(/L[ií]mite|too many|limit/i.test(t) ? 'Gmail llegó a su límite diario de correos; vuelva a intentar mañana.' : `el puente respondió: ${t.slice(0, 160)}`);
  }
}
