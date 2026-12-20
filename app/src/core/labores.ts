// Reconocer la labor escrita a mano: "CAMARA 587", "cmc587", "CMC-587 ne"… Regla del usuario (20-dic): se usa lo que
// ustedes escriben; si no coincide con ninguna labor conocida pero se parece a una, la app solo AVISA "¿no será…?" y
// el usuario confirma. Labor nueva (cámara o crucero nuevo) no es error: se crea su carpeta y empieza en estación 1.
import { normalizarNombre } from '../export/vg';

export interface CodLabor { tipo: string; num: number; orient: string }
const GENERICO = /^(CAMARA|CAM|CM|CAMRA|CAMAR)$/;

/** "CMA 579 SE" → { tipo: 'CMA', num: 579, orient: 'SE' }; "CAMARA 587" → { tipo: '', num: 587, orient: '' }. */
export function parsearLabor(t: string): CodLabor | null {
  const n = normalizarNombre(t);
  const m = /^([A-Z]+)?\s*(\d{2,4})\s*(NE|NW|SE|SW|NO|SO)?\b/.exec(n);
  if (!m) return null;
  const tipo = m[1] && !GENERICO.test(m[1]) ? m[1] : '';
  const orient = (m[3] ?? '').replace('NO', 'NW').replace('SO', 'SW');
  return { tipo, num: Number(m[2]), orient };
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
