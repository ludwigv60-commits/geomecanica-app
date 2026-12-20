// Envío automático a la carpeta SharePoint del trabajo (08 Geomecánica/MAPEOS LUDWIG), con un toque:
// la app manda los archivos a un flujo de Power Automate de la cuenta de la empresa ("Cuando se recibe una solicitud de
// webhook de Teams", conector estándar, acceso Cualquiera) que los crea en la carpeta con SharePoint "Crear archivo".
// No depende de la laptop ni de la cuenta de quien envía. La URL del flujo es privada: viene de fábrica en el APK
// (datos-apk/flujo.txt, nunca en el repositorio) o se pega en ⚙️. Sigue aceptando el puente antiguo de Google.
// Los archivos van tal cual (sin volver a comprimir las fotos).
export const CARPETA_DEFECTO = 'MAPEOS LUDWIG';
/** Flujo de Power Automate de la cuenta de la empresa que deja los archivos en 08 Geomecánica (decisión del usuario 19-dic: va
 *  puesto en la app para que nadie tenga que pegar nada). Si alguien abusa, se regenera el disparador y se cambia aquí. */
export const FLUJO_DEFECTO = 'https://default3e0289c2e3514c79998b8167c83a06.d3.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/00/workflows/e0bdfc297ee94154b8a8fb52a3775667/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=A1gaOGMXn0TsbKmJLQbFVuNLg5HdzFOeN_gSkVWI5RY';
/** Máximo por envío (archivos sin codificar; base64 agrega ~33 %). Probado: 12 MB llegan bien al flujo. */
export const LOTE = 12 * 1048576;
/** ¿Es la URL de un flujo de Power Automate (y no el puente de Google)? */
export const esFlujo = (url: string) => /^https:\/\/[^/]+\.(powerplatform\.com|logic\.azure\.com)(:\d+)?\//i.test(url.trim());
export interface ArchivoEnvio { datos: Uint8Array; nombre: string; tipo: string }

export function base64(d: Uint8Array): string {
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
export async function enviarACarpeta(url: string, carpeta: string, titulo: string, archivos: ArchivoEnvio[], avance?: (t: string) => void, grupos = lotes(archivos), extra?: Record<string, unknown>): Promise<number> {
  if (!grupos.length && extra) grupos = [[]]; // envío solo de datos (ej. fila de la BD), sin archivos
  for (const [i, g] of grupos.entries()) {
    try { await enviarParte(url, carpeta, titulo, g, i, grupos.length, avance, extra); }
    catch (e) {
      if (e instanceof PuenteAntiguo) throw e;
      // un reintento automático por parte (cortes breves de wifi en interior mina)
      try { await new Promise(r => setTimeout(r, 3000)); await enviarParte(url, carpeta, titulo, g, i, grupos.length, avance, extra); }
      catch (e2) { if (e2 instanceof PuenteAntiguo) throw e2; throw new EnvioIncompleto((e2 as Error).message, grupos.slice(i), grupos.length); }
    }
  }
  return grupos.length;
}

async function enviarParte(url: string, carpeta: string, titulo: string, g: ArchivoEnvio[], i: number, n: number, avance?: (t: string) => void, extra?: Record<string, unknown>) {
  {
    avance?.(`Enviando ${n > 1 ? `parte ${i + 1} de ${n} ` : ''}(${(g.reduce((s, a) => s + a.datos.length, 0) / 1048576).toFixed(1)} MB)…`);
    const cuerpo = JSON.stringify({ formato: 'carpeta-lk/1', carpeta: carpeta || CARPETA_DEFECTO, titulo, parte: i + 1, partes: n, archivos: g.map(a => ({ nombre: a.nombre, tipo: a.tipo, b64: base64(a.datos) })), ...extra });
    if (esFlujo(url)) {
      // Power Automate responde 202 (aceptado) y crea los archivos en SharePoint por su cuenta, con sus propios reintentos.
      let r: Response;
      try { r = await fetch(url.trim(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: cuerpo }); }
      catch (e) { throw new Error(`sin conexión con Microsoft (${(e as Error).message}). Revise el wifi o la señal.`); }
      if (r.ok) return;
      const t = await r.text().catch(() => '');
      if (/NotEnabled|Disabled/i.test(t)) throw new Error('el flujo de Power Automate está apagado: actívelo en make.powerautomate.com (Mis flujos).');
      throw new Error(`Power Automate respondió ${r.status}: ${t.slice(0, 160)}`);
    }
    let t = '', ok = false;
    try { const r = await fetch(url.trim(), { method: 'POST', body: cuerpo, redirect: 'follow' }); t = await r.text(); ok = r.ok; }
    catch (e) { throw new Error(`sin conexión con Google (${(e as Error).message}). Revise el wifi o la señal.`); }
    let j: { ok?: boolean; error?: string } = {};
    try { j = JSON.parse(t); } catch { throw new Error('Google no respondió como el puente. Revise la URL del puente en ⚙️.'); }
    if (j.error === 'formato') throw new PuenteAntiguo();
    if (j.error === 'clave') throw new Error('la clave (?k=…) de la URL del puente no coincide con la del script.');
    if (!ok || !j.ok) throw new Error(/L[ií]mite|too many|limit/i.test(t) ? 'Gmail llegó a su límite diario de correos; vuelva a intentar mañana.' : `el puente respondió: ${t.slice(0, 160)}`);
  }
}

// ── Cola en el celular: si no hay señal, el envío queda guardado y sale solo apenas haya conexión ──
export interface EnvioPendiente { id: string; carpeta: string; titulo: string; grupos: ArchivoEnvio[][]; creado: string; extra?: Record<string, unknown> }
const CLAVE_COLA = 'cola-carpeta';
async function leerCola(): Promise<EnvioPendiente[]> { const { leerConfig } = await import('../store'); return (await leerConfig<EnvioPendiente[]>(CLAVE_COLA)) ?? []; }
async function guardarCola(c: EnvioPendiente[]) { const { guardarConfig } = await import('../store'); await guardarConfig(CLAVE_COLA, c); }
export async function encolar(carpeta: string, titulo: string, grupos: ArchivoEnvio[][], extra?: Record<string, unknown>): Promise<void> {
  const c = await leerCola();
  c.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, carpeta, titulo, grupos, creado: new Date().toISOString(), ...(extra ? { extra } : {}) });
  await guardarCola(c);
}
export async function enCola(): Promise<number> { return (await leerCola()).length; }
let vaciando = false;
/** Manda lo guardado en la cola (en orden). Devuelve cuántos envíos se completaron. Lo que no sale queda para la próxima. */
export async function vaciarCola(url: string): Promise<number> {
  if (vaciando || !url) return 0;
  vaciando = true;
  let hechos = 0;
  try {
    for (const p of await leerCola()) {
      try { await enviarACarpeta(url, p.carpeta, p.titulo, [], undefined, p.grupos, p.extra); }
      catch (e) {
        const c = await leerCola(), i = c.findIndex(x => x.id === p.id);
        if (e instanceof EnvioIncompleto && i >= 0) { c[i] = { ...c[i]!, grupos: e.faltan }; await guardarCola(c); }
        throw e;
      }
      await guardarCola((await leerCola()).filter(x => x.id !== p.id));
      hechos++;
    }
  } catch { /* sin señal o puente sin actualizar: se reintenta más tarde */ }
  finally { vaciando = false; }
  return hechos;
}

/** APK: URL del flujo de Power Automate puesta de fábrica (datos-apk/flujo.txt, nunca va al repositorio). */
export async function flujoDeFabrica(): Promise<string | null> {
  try {
    const r = await fetch('./datos-apk/flujo.txt', { cache: 'no-store' });
    if (!r.ok) return null;
    const u = (await r.text()).trim();
    return u && esFlujo(u) ? u : null;
  } catch { return null; }
}
