// Descargar o compartir (WhatsApp, correo, OneDrive) el archivo generado.
export function nombreArchivo(r: { labor: string; desde: string; fecha: string; correlativo: string }, ext: string) {
  const base = ['IG', r.correlativo, r.labor, r.desde, r.fecha].filter(Boolean).join('_').replace(/[^\w.+-]+/g, '_');
  return `${base}.${ext}`;
}
/** 'tocar' = el celular bloqueó el menú porque pasó mucho tiempo desde el toque: hay que pedir otro toque. */
type Entrega = (datos: Uint8Array, nombre: string, tipo: string) => Promise<'compartido' | 'descargado'>;
let alterna: Entrega | null = null;
/** El panel de mapeos (dentro de Claude) entrega los archivos a su manera. */
export const usarEntrega = (f: Entrega) => { alterna = f; };
export async function entregar(datos: Uint8Array, nombre: string, tipo: string, ultimo = false): Promise<'compartido' | 'descargado' | 'tocar'> {
  if (alterna) return alterna(datos, nombre, tipo);
  const blob = new Blob([datos as Uint8Array<ArrayBuffer>], { type: tipo });
  const archivo = new File([blob], nombre, { type: tipo });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [archivo] })) {
    try { await nav.share({ files: [archivo], title: nombre }); return 'compartido'; }
    catch (e) {
      const n = (e as Error).name;
      if (n === 'AbortError') return 'compartido';
      if (n === 'NotAllowedError' && !ultimo) return 'tocar'; // iPhone/Android: el menú solo se abre justo después de un toque
    }
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'descargado';
}
export const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const MIME_PDF = 'application/pdf';

/** Entrega varios archivos juntos: un solo menú de compartir (OneDrive, correo…) con todos. Si el equipo no puede
 *  compartir varios archivos, los descarga uno por uno. */
export async function entregarVarios(archivos: { datos: Uint8Array; nombre: string; tipo: string }[], carpeta: string): Promise<'compartido' | 'descargado' | 'tocar'> {
  const { esApk, entregaNativaVarios } = await import('./nativo');
  if (esApk()) { await entregaNativaVarios(archivos, carpeta); return 'compartido'; }
  if (alterna) { for (const a of archivos) await alterna(a.datos, a.nombre, a.tipo); return 'descargado'; }
  const files = archivos.map(a => new File([new Blob([a.datos as Uint8Array<ArrayBuffer>], { type: a.tipo })], a.nombre, { type: a.tipo }));
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files })) {
    try { await nav.share({ files, title: carpeta }); return 'compartido'; }
    catch (e) { const n = (e as Error).name; if (n === 'AbortError') return 'compartido'; if (n === 'NotAllowedError') return 'tocar'; }
  }
  for (const a of archivos) await entregar(a.datos, a.nombre, a.tipo, true);
  return 'descargado';
}
export const MIME_JPG = 'image/jpeg';
/** Bytes de una foto guardada (data URL), tal cual, sin volver a comprimirla. */
export function bytesDeDataUrl(u: string): Uint8Array {
  const b = atob(u.slice(u.indexOf(',') + 1)); const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
