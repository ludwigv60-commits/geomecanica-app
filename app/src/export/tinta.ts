// Color del "lapicero" con que se llenan los reportes: azul por defecto; negro si la impresora no tiene azul.
// Se guarda en el equipo (no en el reporte) para que valga para todas las descargas.
export type Tinta = 'azul' | 'negro';
const CLAVE = 'lk-tinta';
let actual: Tinta | null = null;

export function tinta(): Tinta {
  if (actual) return actual;
  try { actual = globalThis.localStorage?.getItem(CLAVE) === 'negro' ? 'negro' : 'azul'; } catch { actual = 'azul'; }
  return actual;
}
export function ponerTinta(t: Tinta) {
  actual = t;
  try { globalThis.localStorage?.setItem(CLAVE, t); } catch { /* sin almacenamiento: vale solo para esta sesión */ }
}
/** Color de la tinta en hexadecimal (#RRGGBB). */
export const tintaHex = () => (tinta() === 'negro' ? '#000000' : '#0D339E');
