// Reconocer la labor escrita a mano: "CAMARA 587", "cmc587", "CMC-587 ne"… Regla del usuario (20-dic): se usa lo que
// ustedes escriben; si no coincide con ninguna labor conocida pero se parece a una, la app solo AVISA "¿no será…?" y
// el usuario confirma. Labor nueva (cámara o crucero nuevo) no es error: se crea su carpeta y empieza en estación 1.
import { normalizarNombre } from '../export/vg';

export interface CodLabor { tipo: string; num: number; orient: string }

/** Forma única del código de labor, para reconocer la misma labor escrita distinto por varios ingenieros:
 *  "Cámara C 702 SW", "CM-C 702", "cmc702sw", "CAM. C 702 suroeste" → CMC 702 SW. Igual que en el script de la BD. */
export function codigoTexto(t: string): string {
  return normalizarNombre(t)
    .replace(/\bSUR ?OESTE\b/g, 'SW').replace(/\bSUR ?ESTE\b/g, 'SE').replace(/\bNOR ?OESTE\b/g, 'NW').replace(/\bNOR ?ESTE\b/g, 'NE')
    .replace(/\b(?:CAMARA|CAMRA|CAMAR|CAMA|CAM|CMR)\s([A-F])\b/g, 'CM$1').replace(/\bCM\s([A-F])\b/g, 'CM$1')
    .replace(/\b(?:CRUCERO|CRUC|CRU)\s([A-F])\b/g, 'CR$1').replace(/\bCR\s([A-F])\b/g, 'CR$1')
    .replace(/\b(?:CAMARA|CAMRA|CAMAR|CAMA|CAM|CMR|CRUCERO|LABOR)\b/g, ' ')
    .replace(/\bNO\b/g, 'NW').replace(/\bSO\b/g, 'SW').replace(/\s+/g, ' ').trim();
}
const GENERICO = /^(CM|CR)$/;

/** "CMA 579 SE" → { tipo: 'CMA', num: 579, orient: 'SE' }; "CAMARA 587" → { tipo: '', num: 587, orient: '' }. */
export function parsearLabor(t: string): CodLabor | null {
  const n = codigoTexto(t);
  const m = /(?:^|\s)([A-Z]{2,4})?\s?(\d{3,4})(?:\s(NE|NW|SE|SW))?\b/.exec(n);
  if (!m) return null;
  const tipo = m[1] && !GENERICO.test(m[1]) ? m[1] : '';
  return { tipo, num: Number(m[2]), orient: m[3] ?? '' };
}

/** Labor conocida que se parece a lo escrito (mismo número ±3, mismo tipo y orientación si se escribieron). null = ya es conocida o no se parece a ninguna. */
export function sugerirLabor(escrito: string, conocidas: string[]): string | null {
  const n = normalizarNombre(escrito);
  if (!n || /\b(NORTE|SUR)\b/.test(n)) return null; // rampas: se reconocen por Norte/Sur
  const lista = [...new Set(conocidas.map(normalizarNombre).filter(Boolean))];
  if (lista.includes(n)) return null;
  const c = parsearLabor(n); if (!c) return null;
  let mejor: { nombre: string; d: number } | null = null;
  for (const k of lista) {
    const p = parsearLabor(k); if (!p || !p.tipo) continue;
    const d = Math.abs(p.num - c.num);
    if (d > 3 || (c.tipo && c.tipo !== p.tipo) || (c.orient && c.orient !== p.orient)) continue;
    if (!mejor || d < mejor.d) mejor = { nombre: k, d };
  }
  return mejor && mejor.nombre !== n ? mejor.nombre : null;
}

/** Mismo código de labor aunque se escriba distinto: "CMC 702" = "CMC 702 SW" = "Cámara 702" (mismo número; tipo y
 *  orientación solo cuentan si están escritos en los dos). Las rampas se comparan por su nombre. */
export function mismaLabor(a: string, b: string): boolean {
  const x = normalizarNombre(a), y = normalizarNombre(b);
  if (x === y) return true;
  if (/\b(NORTE|SUR)\b/.test(x) || /\b(NORTE|SUR)\b/.test(y)) return false;
  const p = parsearLabor(x), q = parsearLabor(y);
  return !!p && !!q && p.num === q.num && (p.tipo === q.tipo || !p.tipo || !q.tipo) && (p.orient === q.orient || !p.orient || !q.orient);
}

/** Regla del usuario (20-dic): si esa labor ya se usó con otro nombre, se queda el PRIMERO que se usó. */
export function primeraLabor(escrito: string, usadas: string[]): string {
  return usadas.find(u => u && mismaLabor(u, escrito)) ?? escrito;
}
