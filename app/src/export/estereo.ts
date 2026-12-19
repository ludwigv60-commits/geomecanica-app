// Panel "RED ESTEREOGRÁFICA" del formato: va en la mitad derecha de la vista sección (donde antes iba el dibujo con
// sostenimiento). Red de igual área, hemisferio inferior, con los planos de cada estructura, los ejes posibles de
// cuña (intersecciones) y el eje de la labor; al lado o debajo, la lectura de la red: cada estructura respecto al eje
// (Bieniawski 1989), el eje de cuña más inclinado y la estructura que gobierna. Las unidades de la vista son puntos del PDF (ancho = ptAncho).
import type { Listas, Reporte } from '../model';
import { ajusteDiscontinuidad, anguloRumboEje } from '../core/orientacion';
import { dd3, familiasMedidas, type Fam, type P, type Prim, type Vista } from './croquis';
import { colorFam } from './cunas2d';

const rad = (g: number) => (g * Math.PI) / 180, gra = (r: number) => (r * 180) / Math.PI;
const NAVY = '#0D2A6B', TENUE = '#5B6470';

/** Dirección (trend, plunge) de un vector, llevada al hemisferio inferior. Ejes: x este, y norte, z arriba. */
export function trendPlunge(v: number[]): [number, number] {
  const n = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; let [x, y, z] = v.map(q => q / n) as [number, number, number];
  if (z > 0) { x = -x; y = -y; z = -z; }
  return [(gra(Math.atan2(x, y)) + 360) % 360, gra(Math.asin(Math.min(1, -z)))];
}
/** Normal (hacia arriba) de un plano dado por dip / dip direction. */
export const normalPlano = (dip: number, dipdir: number) => [Math.sin(rad(dip)) * Math.sin(rad(dipdir)), Math.sin(rad(dip)) * Math.cos(rad(dipdir)), Math.cos(rad(dip))];
/** Intersección de dos planos (eje posible de cuña) como trend / plunge; null si son casi paralelos. */
export function interseccion(a: { dip: number; dipdir: number }, b: { dip: number; dipdir: number }): [number, number] | null {
  const p = normalPlano(a.dip, a.dipdir), q = normalPlano(b.dip, b.dipdir);
  const x = [p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!];
  return Math.hypot(x[0]!, x[1]!, x[2]!) < 0.05 ? null : trendPlunge(x);
}

export function vistaEstereo(r: Reporte, aspecto = 135 / 214, ptAncho = 135, _listas?: Partial<Listas>): Vista | null {
  const fams = familiasMedidas(r).slice(0, 6); if (!fams.length) return null;
  // el panel vertical se diseña para 135 pt de ancho (el del formato); en recuadros más anchos todo crece en proporción
  const apais = aspecto > 1.3, esc = apais ? 1 : ptAncho / 135;
  const W = ptAncho / esc, H = W / aspecto, m = 5, prims: Prim[] = [];
  const T = (s: string, x: number, y: number, tam: number, o: { b?: boolean; c?: string; a?: 'izq' | 'der' | 'centro' } = {}) => prims.push({ t: 'texto', p: [x, y], s, tam, negrita: o.b, color: o.c ?? '#111111', ancla: o.a ?? 'izq' });
  const circ = (c: P, rr: number, n = 90): P[] => Array.from({ length: n }, (_, i) => [c[0] + rr * Math.cos((2 * Math.PI * i) / n), c[1] + rr * Math.sin((2 * Math.PI * i) / n)] as P);
  prims.push({ t: 'poly', pts: [[0, 0], [W, 0], [W, H], [0, H]], cerrado: true, relleno: '#FFFFFF' });
  T('RED ESTEREOGRÁFICA', m, H - 9.5, 6.4, { b: true, c: NAVY });
  T('hemisferio inferior · igual área', m, H - 16, 4.3, { c: TENUE });

  // ---- la red ----
  // en vertical, el radio deja sitio abajo para la leyenda (2 columnas) y las dos filas de datos, sea cual sea el alto
  const abajo = 15 + (fams.length + 2) * 8 + 20 + 4;
  const R = apais ? Math.min((H - 34) / 2, W * 0.19) : Math.max(14, Math.min(W * 0.36, (H - 27 - abajo) / 2));
  const c: P = apais ? [m + 6 + R, H - 24 - R] : [W / 2, H - 27 - R];
  const pr = (tr: number, pl: number): P => { const rr = R * Math.SQRT2 * Math.sin(rad(90 - pl) / 2); return [c[0] + rr * Math.sin(rad(tr)), c[1] + rr * Math.cos(rad(tr))]; };
  prims.push({ t: 'poly', pts: circ(c, R), cerrado: true, relleno: '#F4F7FB', borde: '#1B2330', ancho: 0.8 });
  for (const pl of [30, 60]) prims.push({ t: 'poly', pts: circ(c, R * Math.SQRT2 * Math.sin(rad(90 - pl) / 2)), cerrado: true, borde: '#C9D2DE', ancho: 0.3 }); // buzamiento 30° y 60°
  for (let az = 0; az < 360; az += 10) { const k = az % 90 === 0 ? 0.07 : az % 30 === 0 ? 0.045 : 0.025, s = Math.sin(rad(az)), co = Math.cos(rad(az)); prims.push({ t: 'poly', pts: [[c[0] + R * s, c[1] + R * co], [c[0] + R * (1 - k) * s, c[1] + R * (1 - k) * co]], borde: '#1B2330', ancho: az % 90 === 0 ? 0.7 : 0.35 }); }
  prims.push({ t: 'poly', pts: [[c[0] - R * 0.05, c[1]], [c[0] + R * 0.05, c[1]]], borde: '#8A94A3', ancho: 0.35 }, { t: 'poly', pts: [[c[0], c[1] - R * 0.05], [c[0], c[1] + R * 0.05]], borde: '#8A94A3', ancho: 0.35 });
  T('N', c[0], c[1] + R + 2.2, 5.6, { b: true, a: 'centro' }); T('E', c[0] + R + 2.4, c[1] - 1.7, 4.6, { c: TENUE }); T('S', c[0], c[1] - R - 6, 4.6, { c: TENUE, a: 'centro' }); T('O', c[0] - R - 2.4, c[1] - 1.7, 4.6, { c: TENUE, a: 'der' });
  if (r.azimut != null) prims.push({ t: 'poly', pts: [pr(r.azimut + 180, 0), pr(r.azimut, 0)], borde: '#555555', ancho: 0.7, trazos: [2.2, 1.4] });
  const vec = (tr: number, pl: number) => [Math.sin(rad(tr)) * Math.cos(rad(pl)), Math.cos(rad(tr)) * Math.cos(rad(pl)), -Math.sin(rad(pl))];
  for (const f of fams) { // círculo mayor de cada plano y su polo
    const s = vec(f.dipdir - 90, 0), d = vec(f.dipdir, f.dip), pts: P[] = [];
    for (let k = 0; k <= 60; k++) { const t = (Math.PI * k) / 60; const [tr, pl] = trendPlunge([0, 1, 2].map(i => Math.cos(t) * s[i]! + Math.sin(t) * d[i]!)); pts.push(pr(tr, pl)); }
    const col = colorFam(fams, f);
    prims.push({ t: 'poly', pts, borde: col, ancho: f.abrev === 'SD' ? 1.2 : 1.7 });
    const [ptr, ppl] = trendPlunge(normalPlano(f.dip, f.dipdir)), pp = pr(ptr, ppl), q = R * 0.035;
    prims.push({ t: 'poly', pts: [[pp[0] - q, pp[1] - q], [pp[0] + q, pp[1] - q], [pp[0] + q, pp[1] + q], [pp[0] - q, pp[1] + q]], cerrado: true, relleno: col, borde: '#FFFFFF', ancho: 0.3 });
  }
  for (let i = 0; i < fams.length; i++) for (let j = i + 1; j < fams.length; j++) { // ejes posibles de cuña
    const x = interseccion(fams[i]!, fams[j]!); if (!x) continue;
    prims.push({ t: 'poly', pts: circ(pr(x[0], x[1]), R * 0.04, 14), cerrado: true, relleno: '#111111', borde: '#FFFFFF', ancho: 0.3 });
  }

  // ---- lectura de la red: lo que el diagrama dice y no está en otra parte del formato ----
  // cada estructura respecto al eje de la labor (Bieniawski 1989), el eje de cuña más inclinado y la que gobierna
  const lx0 = apais ? c[0] + R + 14 : m, lw = apais ? W - lx0 - m : W - 2 * m, paso = 8;
  let ly = apais ? H - 30 : c[1] - R - 15;
  const COL_CAL: Record<number, string> = { 0: '#1B5E20', [-2]: '#1B5E20', [-5]: '#B26B00', [-10]: '#B3261E', [-12]: '#B3261E' };
  const az = r.azimut;
  // palabras simples, para que lo entienda quien trabaja en la labor
  const PALABRA: Record<number, string> = { 0: 'BUENO', [-2]: 'BUENO', [-5]: 'REGULAR', [-10]: 'MALO', [-12]: 'MALO' };
  T(az != null ? '¿CÓMO CORTA CADA FAMILIA A LA LABOR?' : 'FAMILIAS', lx0, ly, 4.2, { b: true, c: NAVY }); ly -= paso;
  const malas: string[] = []; let peorAj = 0;
  for (const f of fams) {
    const col = colorFam(fams, f), nom = `${f.abrev}${f.n}`;
    prims.push({ t: 'poly', pts: [[lx0, ly + 1.8], [lx0 + 7, ly + 1.8]], borde: col, ancho: 1.6 });
    T(nom, lx0 + 9, ly, 5, { b: true, c: f.abrev === 'SD' ? '#111111' : col });
    if (az != null) {
      const aj = ajusteDiscontinuidad(f, az), ang = anguloRumboEje(f.dipdir, az);
      T(f.dip < 20 ? 'casi echada' : ang <= 30 ? 'va a lo largo de la labor' : ang >= 60 ? 'cruza la labor' : 'va en diagonal', lx0 + 24, ly, 4.4, { c: '#111111' });
      const cc = COL_CAL[aj.ajuste] ?? TENUE;
      prims.push({ t: 'poly', pts: circ([lx0 + lw - 30, ly + 1.7], 1.7, 14), cerrado: true, relleno: cc });
      T(PALABRA[aj.ajuste] ?? '', lx0 + lw - 26.5, ly, 4.4, { b: true, c: cc });
      if (aj.ajuste <= -10) malas.push(nom);
      peorAj = Math.min(peorAj, aj.ajuste);
    } else T(`${Math.round(f.dip)}°/${dd3(f.dipdir)}°`, lx0 + 24, ly, 4.4, { c: TENUE });
    ly -= paso;
  }
  prims.push({ t: 'poly', pts: circ([lx0 + 3.5, ly + 1.8], 1.5, 12), cerrado: true, relleno: '#111111' });
  T('punto negro: cruce de dos familias (posible cuña)', lx0 + 9, ly, 4, { c: TENUE });
  ly -= paso + 1;
  {
    const hC = 20, yT = ly + 5;
    const fondo = az == null ? '#F4F6F9' : malas.length ? COL_CAL[-12]! : peorAj <= -5 ? COL_CAL[-5]! : COL_CAL[0]!, tinta = az == null ? NAVY : '#FFFFFF';
    prims.push({ t: 'poly', pts: [[lx0, yT - hC], [lx0 + lw, yT - hC], [lx0 + lw, yT], [lx0, yT]], cerrado: true, relleno: fondo, borde: fondo, ancho: 0.5 });
    const v = az == null ? 'Falta el azimut de la labor' : malas.length ? `CUIDADO CON ${malas.join(', ')}` : peorAj <= -5 ? 'ORIENTACIÓN REGULAR' : 'ORIENTACIÓN BUENA';
    const sub = az == null ? '' : malas.length ? 'Desatar bien y sostener según la indicación' : peorAj <= -5 ? 'Revisar corona y hastiales al desatar' : 'Ninguna familia desfavorable para el avance';
    let tam = 7.4; while (tam > 4.6 && v.length * tam * 0.56 > lw - 6) tam -= 0.3;
    T(v, lx0 + 3, yT - 9, tam, { b: true, c: tinta });
    let ts = 4.3; while (ts > 3.2 && sub.length * ts * 0.5 > lw - 6) ts -= 0.2;
    if (sub) T(sub, lx0 + 3, yT - 16, ts, { c: tinta });
  }
  if (esc !== 1) for (const p of prims) {
    if (p.t === 'poly') { p.pts = p.pts.map(q => [q[0] * esc, q[1] * esc] as P); if (p.ancho) p.ancho *= esc; if (p.trazos) p.trazos = p.trazos.map(x => x * esc); }
    else { p.p = [p.p[0] * esc, p.p[1] * esc]; p.tam = (p.tam ?? 6) * esc; }
  }
  return { prims, caja: [0, 0, W * esc, H * esc], notas: [] };
}
