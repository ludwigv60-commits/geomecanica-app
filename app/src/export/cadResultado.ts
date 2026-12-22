// Resultado del ENVIAR MAPEO AL CAD de vuelta en la app.
// Cada envío lleva un canal al azar y una clave AES-256 nueva (generados aquí). El proceso en la nube cifra el resultado
// con esa clave y lo deja en ntfy.sh/<canal> (servicio público y gratuito de avisos): ntfy solo ve texto ilegible.
// La app consulta el canal y descifra. ntfy guarda los avisos ~12 horas.

export interface AvisoCAD { canal: string; clave: string }
export interface ResultadoCAD { id?: string; estado: 'OK' | 'NO_DIBUJADO' | 'ERROR'; paso?: string; mensaje?: string; carpeta?: string; pk_topo?: number }
export interface EnvioCAD { id: string; labor: string; desde: number | null; hasta: number | null; enviado: string; aviso: AvisoCAD; resultado?: ResultadoCAD; recibido?: string;
  /** pedido tal como se mandó (sin datos de Topografía): sirve para REENVIAR */
  pedido?: unknown }

const CLAVE = 'lk-cad-envios';
const NTFY = 'https://ntfy.sh';
const DIAS = 7;

const b64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const deB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export function nuevoAviso(): AvisoCAD {
  const al = crypto.getRandomValues(new Uint8Array(18)), k = crypto.getRandomValues(new Uint8Array(32));
  return { canal: 'lkcad-' + b64(al).replace(/[+/=]/g, ''), clave: b64(k) };
}

export function enviosCAD(): EnvioCAD[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLAVE) ?? '[]') as EnvioCAD[];
    const lim = Date.now() - DIAS * 86400000;
    return l.filter(e => Date.parse(e.enviado) > lim);
  } catch { return []; }
}
const guardar = (l: EnvioCAD[]) => localStorage.setItem(CLAVE, JSON.stringify(l.slice(-30)));

export function anotarEnvioCAD(e: EnvioCAD, reemplaza?: string): void {
  guardar([...enviosCAD().filter(x => x.id !== e.id && x.id !== reemplaza), e]);
}

/** Quitar un envío de la lista (botón Eliminar). */
export function quitarEnvioCAD(id: string): void { guardar(enviosCAD().filter(x => x.id !== id)); }

/** Pedido nuevo (otro id y otra clave) para reenviar uno anterior. */
export function pedidoReenvio<T extends { id: string; aviso: AvisoCAD }>(p: T): T {
  return { ...p, id: `cad${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, aviso: nuevoAviso() };
}

/** Pedido del usuario (22-dic): lo DIBUJADO se ve 1 minuto y se quita; quedan los pendientes, los no dibujados y los errores. */
export const MOSTRAR_OK_MS = 60000;
export function visibles(l: EnvioCAD[], ahora = Date.now()): EnvioCAD[] {
  return l.filter(e => e.resultado?.estado !== 'OK' || ahora - Date.parse(e.recibido ?? e.enviado) < MOSTRAR_OK_MS);
}

export async function descifrar(caja: string, clave: string): Promise<ResultadoCAD> {
  const b = deB64(caja.trim()), k = await crypto.subtle.importKey('raw', deB64(clave), 'AES-GCM', false, ['decrypt']);
  const txt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, k, b.slice(12));
  return JSON.parse(new TextDecoder().decode(txt));
}

/** Consulta los envíos sin resultado. Devuelve la lista actualizada (y la guarda). */
export async function revisarCAD(f: typeof fetch = fetch): Promise<EnvioCAD[]> {
  const l = enviosCAD();
  let cambio = false;
  for (const e of l) {
    if (e.resultado) continue;
    try {
      const r = await f(`${NTFY}/${encodeURIComponent(e.aviso.canal)}/json?poll=1&since=all`);
      if (!r.ok) continue;
      for (const linea of (await r.text()).split('\n')) {
        if (!linea.trim()) continue;
        const m = JSON.parse(linea) as { event?: string; message?: string };
        if (m.event !== 'message' || !m.message) continue;
        try { e.resultado = await descifrar(m.message, e.aviso.clave); e.recibido = new Date().toISOString(); cambio = true; break; }
        catch { /* no era para esta clave */ }
      }
    } catch { /* sin señal: se intenta luego */ }
  }
  if (cambio) guardar(l);
  return l;
}

/** Texto corto para el usuario. */
export function textoEnvio(e: EnvioCAD): { icono: string; titulo: string; detalle: string } {
  const pk = e.desde != null ? ` PK ${e.desde}${e.hasta != null ? ` a ${e.hasta}` : ''}` : '';
  const quien = `${e.labor}${pk}`;
  const r = e.resultado;
  if (!r) {
    const horas = (Date.now() - Date.parse(e.enviado)) / 3600000;
    return horas > 12
      ? { icono: '⚠️', titulo: `${quien}: sin respuesta`, detalle: 'Pasaron más de 12 horas. Revise el aviso en Teams o vuelva a enviar.' }
      : { icono: '⏳', titulo: `${quien}: dibujando…`, detalle: `Enviado ${new Date(e.enviado).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}. Suele tardar 1 a 3 minutos.` };
  }
  if (r.estado === 'OK') return { icono: '✅', titulo: `${quien}: DIBUJADO EN EL CAD`, detalle: r.mensaje ?? '' };
  if (r.estado === 'NO_DIBUJADO') return { icono: '🟡', titulo: `${quien}: AÚN NO DIBUJADA POR TOPOGRAFÍA`, detalle: r.mensaje ?? '' };
  return { icono: '❌', titulo: `${quien}: NO SE DIBUJÓ`, detalle: `${r.paso ? `Paso: ${r.paso}. ` : ''}${r.mensaje ?? ''}` };
}
