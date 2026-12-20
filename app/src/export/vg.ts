// REPORTE V.G. (el Excel que se envía a Marcobre): se llena la plantilla V.G. REAL de la supervisión con los datos del mapeo.
// La plantilla vacía es privada (viene en el paquete de datos, nunca en el código público). Aquí solo se cambian las celdas
// de datos; todas las fórmulas (Q, GSI, RMR c, tipo, cobertura, código VG) quedan como están y Excel las recalcula al abrir.
// La foto frontal va LIMPIA y las trazas van encima como dibujos de Excel (líneas y cuadros de texto) que se pueden mover o borrar.
import JSZip from 'jszip';
import type { Reporte, Trazas } from '../model';
import type { ParamId } from '../core/rmr';
import { esCamara, rampaDe } from '../core/cobertura';
import { pk } from '../ia/autollenado';
import { alargar, colorFamilia, etiquetas, rotulos } from '../ia/anotacion';
import { codigoSLT } from './modelo';
import { lineasSostenimiento } from './datos';
import { zonaQueManda } from './bdGeo';
import { calcular } from '../calc';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const NOMBRE_TIPO: Record<string, string> = { SD: 'Familia de discontinuidad', F: 'Falla', V: 'Veta', C: 'Contacto', A: 'Aleatoria' };
/** Fila de Hoja4 (la plantilla) donde está el texto "D1:75°/040°" de cada estructura: los rótulos de la foto se enlazan ahí. */
const FILA_HOJA4: Record<string, number> = { C: 1, C1: 2, C2: 3, D1: 4, D2: 5, D3: 6, D4: 7, D5: 8, D6: 9, A: 10, A1: 11, A2: 12, A3: 13, A4: 14, A5: 15, A6: 16, F: 17, F1: 18, F2: 19, F3: 20, F4: 21, F5: 22 };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fechaDMY = (iso: string, sep = '/') => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}${sep}${m[2]}${sep}${m[1]}` : ''; };
const sinTilde = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** Iniciales como las pone la supervisión: nombre + primer apellido ("Kenyu Prudencio" → KP). */
export function iniciales(nombre: string): string {
  const p = (nombre || '').replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter(Boolean);
  return p.length ? (p[0]![0]! + (p[1]?.[0] ?? '')).toUpperCase() : '';
}

/** Dónde va y cómo se llama el V.G. (el número de estación lo pone el flujo en lugar de {N}). */
export function destinoVG(r: Reporte, raiz = '5. Mapeos/Registro de mapeos') {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(r.fecha || '');
  const anio = m?.[1] ?? String(new Date().getFullYear()), mes = Number(m?.[2] ?? new Date().getMonth() + 1);
  const rp = rampaDe(r), camara = esCamara(r) || !rp;
  const carpetaLabor = camara ? normalizarNombre(r.labor) : `RAMPA ${rp!.toUpperCase()}`;
  const corto = camara ? carpetaLabor : `RP ${rp!.toUpperCase()}`;
  const turno = `Turno ${r.turno === 'Noche' ? 'Noche' : 'Dia'}`;
  const base = `${corto}  ${fechaDMY(r.fecha, '_')},  ${turno} {N}`;
  return {
    carpeta: `${raiz}/${anio}/${String(mes).padStart(2, '0')}. ${MESES[mes - 1]}/${carpetaLabor}`,
    xlsx: `V.G. ${base}.xlsx`, foto: `${base}.jpeg`, carpetaLabor,
  };
}

/** Igual que destinoVG pero para el flujo: en cámaras el nombre de la labor va como {LABOR} y el flujo pone el que ya usa la BD
 *  (el primero que se usó, aunque este celular lo escriba distinto). El número de estación va como {N}. */
export function destinoVGFlujo(r: Reporte, raiz = '5. Mapeos/Registro de mapeos') {
  const d = destinoVG(r, raiz), camara = esCamara(r) || !rampaDe(r);
  const con = (t: string) => camara ? t.split(d.carpetaLabor).join('{LABOR}') : t;
  return { carpeta: con(d.carpeta), xlsx: con(d.xlsx), pdf: con(d.foto.replace(/\.jpeg$/, '.pdf')) };
}

/** Limpia lo escrito sin cambiar la labor: mayúsculas, sin tildes ni signos, letras y números separados ("cma-579se" → "CMA 579 SE"). */
export function normalizarNombre(t: string): string {
  return sinTilde(t || '').toUpperCase().replace(/[._\-/\\,]+/g, ' ')
    .replace(/([A-Z])(\d)/g, '$1 $2').replace(/(\d)([A-Z])/g, '$1 $2').replace(/\s+/g, ' ').trim();
}

// ---------- celdas ----------
type Run = { t: string; b?: boolean };
function celda(xml: string, ref: string, v: number | string | Run[] | null): string {
  const re = new RegExp(`<c r="${ref}"(?=[ >/])([^>]*?)(?:/>|>[\\s\\S]*?</c>)`);
  const m = re.exec(xml);
  const s = m ? / s="(\d+)"/.exec(m[1]!)?.[1] : undefined;
  const st = s ? ` s="${s}"` : '';
  let nuevo: string;
  if (v == null || v === '') nuevo = `<c r="${ref}"${st}/>`;
  else if (typeof v === 'number') nuevo = `<c r="${ref}"${st}><v>${v}</v></c>`;
  else if (typeof v === 'string') nuevo = `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  else nuevo = `<c r="${ref}"${st} t="inlineStr"><is>${v.map(x => `<r><rPr>${x.b ? '<b/>' : ''}<sz val="11"/><rFont val="Arial"/><family val="2"/></rPr><t xml:space="preserve">${esc(x.t)}</t></r>`).join('')}</is></c>`;
  if (m) return xml.replace(m[0], nuevo);
  // la celda no existe: se agrega en su fila (en orden de columna)
  const fila = Number(/\d+$/.exec(ref)![0]);
  const rf = new RegExp(`(<row r="${fila}"[^>]*>)([\\s\\S]*?)(</row>)`).exec(xml);
  if (!rf) return xml;
  const col = (c: string) => [...c.replace(/\d+/g, '')].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
  const celdas = [...rf[2]!.matchAll(/<c r="([A-Z]+)\d+"[\s\S]*?(?:\/>|<\/c>)/g)];
  const antes = celdas.find(x => col(x[1]!) > col(ref));
  const cuerpo = antes ? rf[2]!.replace(antes[0], nuevo + antes[0]) : rf[2]! + nuevo;
  return xml.replace(rf[0], rf[1] + cuerpo + rf[3]);
}

/** Estructuras con su código como en la ficha VG (D1, D2…, F1…, C1…), con la misma numeración que los rótulos de la foto. */
export function estructurasVG(r: Reporte) {
  const et = etiquetas(r.familias);
  const z = zonaQueManda(r), p = r.rmr[z] ?? {};
  return r.familias.map((f, i) => {
    const codigo = et[i]!.texto.split(':')[0]!;
    const dip = f.dip != null ? `${Math.round(f.dip)}°` : '°';
    const dd = f.dipdir != null ? `${String(Math.round(f.dipdir)).padStart(3, '0')}°` : '°';
    return { i, codigo, linea: `${codigo}: ${dip}/${dd}, ${NOMBRE_TIPO[f.abrev] ?? f.abrev}: ${codigoSLT(f, p)}.` };
  });
}

export function textoDescripcion(r: Reporte): Run[] {
  const z = zonaQueManda(r), lit = r.litologia?.[z] || r.litologia?.CORONA || r.litologia?.HI || r.litologia?.HD || '';
  const es = estructurasVG(r);
  // como lo escribe la supervisión: "Presenta 03 familias de discontinuidades y 1 falla:"
  const nD = r.familias.filter(f => f.abrev === 'SD').length;
  const SING: Record<string, [string, string]> = { F: ['falla', 'fallas'], V: ['veta', 'vetas'], C: ['contacto', 'contactos'], A: ['aleatoria', 'aleatorias'] };
  const otras = Object.entries(SING).map(([k, [u, v]]) => { const n = r.familias.filter(f => f.abrev === k).length; return n ? `${n} ${n === 1 ? u : v}` : ''; }).filter(Boolean);
  const resto = otras.length ? ` y ${otras.length > 1 ? `${otras.slice(0, -1).join(', ')} y ${otras.at(-1)}` : otras[0]}` : '';
  const cab = es.length ? ` Presenta ${String(nD).padStart(2, '0')} familias de discontinuidades${resto}:\n` : ' Sin estructuras registradas.\n';
  const runs: Run[] = [
    { t: 'Formación Geológica / Alteracion :', b: true }, { t: `${lit}\n\n` },
    { t: 'Macizo Rocoso: ', b: true }, { t: `${r.condicion ? ` ${r.condicion}` : ''}\n\n` },
    { t: 'Discontinuidades:', b: true }, { t: cab },
  ];
  for (const e of es) { const k = e.linea.indexOf(','); runs.push({ t: e.linea.slice(0, k + 1), b: true }, { t: e.linea.slice(k + 1) + '\n' }); }
  return runs;
}

const PUNTAJE: Record<string, ParamId> = { G17: 'ucs', G18: 'rqd', G19: 'espaciamiento', G20: 'persistencia', G21: 'abertura', G22: 'rugosidad', I17: 'relleno', I18: 'alteracion', I19: 'agua' };

/** Celdas de la hoja 1 con los datos del mapeo (lo vacío en la app queda vacío). */
export function celdasVG(r: Reporte): Record<string, number | string | Run[] | null> {
  const c = calcular(r), z = zonaQueManda(r), p = r.rmr[z] ?? {}, q = r.q[z] ?? {};
  const rp = rampaDe(r), camara = esCamara(r) || !rp;
  let desde = pk(r.desde ?? ''), hasta = pk(r.hasta ?? '');
  if (hasta == null && desde != null && r.avance != null) hasta = Math.round((desde + r.avance) * 10) / 10;
  const hora = r.creado ? new Date(r.creado).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: false }) : '';
  const revisa = r.firmas?.find(f => /SYSTRA/i.test(f.rol))?.nombre ?? '';
  const sost = lineasSostenimiento(r);
  const tipo = c.tipoFinal ? c.tipoFinal.replace('-', '') : '';
  const obs = [`\n-Colocar sostenimiento para roca TIPO ST: ${tipo}`, ...sost, ...(r.observaciones ? [r.observaciones] : [])].join('\n');
  const jvT = r.jv != null && Number.isFinite(r.jv) ? Math.round(r.jv) : null;
  const [jx, jy, jz] = jvT == null ? [null, null, null] : [Math.ceil(jvT / 3), Math.ceil((jvT - Math.ceil(jvT / 3)) / 2), jvT - Math.ceil(jvT / 3) - Math.ceil((jvT - Math.ceil(jvT / 3)) / 2)];
  // cámaras: su PK propio va en A10/C10 y el "PK de cobertura" (E10/F10) es el PK de la rampa en el empalme (de ahí sale la cobertura)
  const pkR = camara ? pk(r.pkRampa ?? '') : null;
  const v: Record<string, number | string | Run[] | null> = {
    A4: `PROYECTO JUSTA SUBTERRANEA${rp ? ` RP ${rp.toUpperCase()}` : ''}`,
    E8: camara ? normalizarNombre(r.labor) : `RAMPA ${rp!.toUpperCase()}`,
    A10: desde, C10: hasta,
    ...(pkR != null ? { E10: pkR, F10: pkR } : {}),
    N2: r.ancho ?? null, N3: r.alto ?? null,
    Q10: null, // la estación la pone el flujo con la BD (misma numeración que la BD)
    A11: `Realizado: ${iniciales(r.supervisor)}       Revisado: ${iniciales(revisa)}`,
    E11: hora ? `Hora: ${hora}` : 'Hora:', G11: `Fecha: ${fechaDMY(r.fecha)}`,
    // juntas por metro en x, y, z (como en los V.G. llenados a mano: el Jv repartido en tres, ej. 20 → 7, 7, 6) y RQD = 115 − 3.3·Jv
    Q11: jx, Q12: jy, Q13: jz,
    C17: jvT != null ? Math.round(Math.min(100, Math.max(0, 115 - 3.3 * jvT)) * 10) / 10 : c.rqd != null ? Math.round(Math.max(10, c.rqd) * 10) / 10 : null,
    C18: q.jn ?? null, C19: q.jr ?? null, C20: q.ja ?? null, C21: q.jw ?? null, C22: q.srf ?? null,
    H22: r.ajuste[z] ?? null,
    A28: textoDescripcion(r),
    A77: [{ t: 'Perfil de la sección de excavación:', b: true }, { t: ' ' }],
    A80: [{ t: 'Observaciones: ', b: true }, { t: obs }],
  };
  for (const [ref, id] of Object.entries(PUNTAJE)) v[ref] = typeof p[id] === 'number' ? p[id]! : null;
  return v;
}

// ---------- dibujos (foto + trazas editables) ----------
const EMU_PX = 9525, EMU_PT = 12700;
type Geo = { colX: (c: number) => number; rowY: (r: number) => number; aCelda: (x: number, y: number) => { col: number; colOff: number; row: number; rowOff: number } };
function geometria(hoja: string): Geo {
  const ancho: Record<number, number> = {};
  const def = Number(/defaultColWidth="([\d.]+)"/.exec(hoja)?.[1] ?? 8.43);
  for (const m of hoja.matchAll(/<col min="(\d+)" max="(\d+)" width="([\d.]+)"/g)) for (let i = +m[1]!; i <= +m[2]!; i++) ancho[i - 1] = +m[3]!;
  const alto: Record<number, number> = {};
  const defH = Number(/defaultRowHeight="([\d.]+)"/.exec(hoja)?.[1] ?? 15);
  for (const m of hoja.matchAll(/<row r="(\d+)"[^>]*?ht="([\d.]+)"/g)) alto[+m[1]! - 1] = +m[2]!;
  const pxCol = (w: number) => Math.trunc(((256 * w + Math.trunc(128 / 7)) / 256) * 7);
  const wc = (c: number) => pxCol(ancho[c] ?? def) * EMU_PX, hr = (r: number) => (alto[r] ?? defH) * EMU_PT;
  const colX = (c: number) => { let x = 0; for (let i = 0; i < c; i++) x += wc(i); return x; };
  const rowY = (r: number) => { let y = 0; for (let i = 0; i < r; i++) y += hr(i); return y; };
  const aCelda = (x: number, y: number) => {
    let col = 0, cx = 0; while (cx + wc(col) <= x && col < 500) { cx += wc(col); col++; }
    let row = 0, ry = 0; while (ry + hr(row) <= y && row < 5000) { ry += hr(row); row++; }
    return { col, colOff: Math.round(x - cx), row, rowOff: Math.round(y - ry) };
  };
  return { colX, rowY, aCelda };
}
const ancla = (g: Geo, x0: number, y0: number, x1: number, y1: number, cuerpo: string) => {
  const a = g.aCelda(Math.min(x0, x1), Math.min(y0, y1)), b = g.aCelda(Math.max(x0, x1), Math.max(y0, y1));
  return `<xdr:twoCellAnchor editAs="oneCell"><xdr:from><xdr:col>${a.col}</xdr:col><xdr:colOff>${a.colOff}</xdr:colOff><xdr:row>${a.row}</xdr:row><xdr:rowOff>${a.rowOff}</xdr:rowOff></xdr:from><xdr:to><xdr:col>${b.col}</xdr:col><xdr:colOff>${b.colOff}</xdr:colOff><xdr:row>${b.row}</xdr:row><xdr:rowOff>${b.rowOff}</xdr:rowOff></xdr:to>${cuerpo}<xdr:clientData/></xdr:twoCellAnchor>`;
};
/** Quita el valor guardado de las celdas con fórmula (Excel lo recalcula al abrir). */
const sinCache = (x: string) => x.replace(/(<c [^>]*?)( t="(?:str|e|b|n)")?(>\s*<f(?:[^>]*?\/>|[^>]*>[^<]*<\/f>))\s*<v[^>]*>[^<]*<\/v>/g, '$1$3');
const hex = (c: string) => c.replace('#', '').toUpperCase().slice(0, 6);

export interface FotoVG { jpg: Uint8Array; w: number; h: number; trazas?: Trazas }

function dibujos(r: Reporte, g: Geo, foto: FotoVG, rId: string, idIni: number): string {
  // la foto ocupa el recuadro "Frontal" (A62:I75), sin deformarse y centrada
  const X0 = g.colX(0), X1 = g.colX(9), Y0 = g.rowY(61), Y1 = g.rowY(75), marg = 60000;
  const k = Math.min((X1 - X0 - 2 * marg) / foto.w, (Y1 - Y0 - 2 * marg) / foto.h);
  const W = foto.w * k, H = foto.h * k, fx = X0 + (X1 - X0 - W) / 2, fy = Y0 + (Y1 - Y0 - H) / 2;
  let id = idIni, out = '';
  out += ancla(g, fx, fy, fx + W, fy + H, `<xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${id++}" name="Foto frontal"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="${Math.round(fx)}" y="${Math.round(fy)}"/><a:ext cx="${Math.round(W)}" cy="${Math.round(H)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic>`);
  const t = foto.trazas;
  if (!t?.segmentos.length) return out;
  const kt = W / t.w, px = (x: number) => fx + x * kt, py = (y: number) => fy + y * kt;
  const segs = alargar(t.segmentos, t.w, t.h);
  const nombres = etiquetas(r.familias);
  for (const s of segs) {
    const pts = s.pts && s.pts.length > 1 ? s.pts : [[s.x1, s.y1], [s.x2, s.y2]] as [number, number][];
    // un trazo curvo se parte en tramos rectos (máx. 12) para que cada uno se pueda mover o borrar
    const paso = Math.max(1, Math.ceil((pts.length - 1) / 12));
    const color = hex(colorFamilia(r.familias, s.familia));
    for (let i = 0; i < pts.length - 1; i += paso) {
      const [a, b] = [pts[i]!, pts[Math.min(pts.length - 1, i + paso)]!];
      const x0 = px(a[0]), y0 = py(a[1]), x1 = px(b[0]), y1 = py(b[1]);
      const flip = `${x1 < x0 ? ' flipH="1"' : ''}${y1 < y0 ? ' flipV="1"' : ''}`;
      out += ancla(g, x0, y0, x1, y1, `<xdr:cxnSp macro=""><xdr:nvCxnSpPr><xdr:cNvPr id="${id++}" name="Traza ${esc(nombres[s.familia]?.texto.split(':')[0] ?? '')}"/><xdr:cNvCxnSpPr/></xdr:nvCxnSpPr><xdr:spPr><a:xfrm${flip}><a:off x="${Math.round(Math.min(x0, x1))}" y="${Math.round(Math.min(y0, y1))}"/><a:ext cx="${Math.round(Math.abs(x1 - x0))}" cy="${Math.round(Math.abs(y1 - y0))}"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="38100" cap="rnd"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill></a:ln></xdr:spPr></xdr:cxnSp>`);
    }
  }
  // rótulo blanco "D1:75°/040°" sobre la traza más larga de cada estructura, enlazado a Hoja4 como en la plantilla
  for (const ro of rotulos(segs)) {
    const texto = nombres[ro.familia]?.texto ?? '', cod = texto.split(':')[0]!, fila = FILA_HOJA4[cod];
    const bw = 1031022, bh = 290081, cx = px(ro.x), cy = py(ro.y);
    const rot = Math.round(((ro.ang % 360) + 360) % 360 * 60000);
    const enlace = fila ? ` textlink="Hoja4!A${fila}"` : '';
    const run = `<a:rPr lang="es-PE" sz="1100" b="1"><a:solidFill><a:srgbClr val="000000"/></a:solidFill><a:latin typeface="Calibri"/></a:rPr>`;
    const parrafo = fila
      ? `<a:p><a:pPr algn="ctr"/><a:fld id="{8B19B9CC-EAC1-47DE-9385-F2D26315B${String(100 + ro.familia).padStart(3, '0')}}" type="TxLink">${run}<a:pPr algn="ctr"/><a:t>${esc(texto.replace(/^(\w+):/, '$1:'))}</a:t></a:fld></a:p>`
      : `<a:p><a:pPr algn="ctr"/><a:r>${run}<a:t>${esc(texto)}</a:t></a:r></a:p>`;
    out += ancla(g, cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2, `<xdr:sp macro=""${enlace}><xdr:nvSpPr><xdr:cNvPr id="${id++}" name="Rótulo ${esc(cod)}"/><xdr:cNvSpPr txBox="1"/></xdr:nvSpPr><xdr:spPr><a:xfrm rot="${rot}"><a:off x="${Math.round(cx - bw / 2)}" y="${Math.round(cy - bh / 2)}"/><a:ext cx="${bw}" cy="${bh}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="7F7F7F"/></a:solidFill></a:ln></xdr:spPr><xdr:txBody><a:bodyPr vertOverflow="clip" horzOverflow="clip" wrap="none" lIns="36000" tIns="18000" rIns="36000" bIns="18000" rtlCol="0" anchor="ctr"/><a:lstStyle/>${parrafo}</xdr:txBody></xdr:sp>`);
  }
  return out;
}

/** Llena la plantilla V.G. y devuelve el .xlsx. */
export async function generarVG(r: Reporte, plantilla: ArrayBuffer | Uint8Array, foto?: FotoVG | null): Promise<Uint8Array> {
  const z = await JSZip.loadAsync(plantilla);
  const rutaHoja = 'xl/worksheets/sheet1.xml';
  let hoja = await z.file(rutaHoja)!.async('string');
  for (const [ref, v] of Object.entries(celdasVG(r))) hoja = celda(hoja, ref, v);
  z.file(rutaHoja, hoja);
  // sin resultados viejos de la plantilla en las fórmulas: Excel los calcula con los datos nuevos
  for (const f of Object.keys(z.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n) && n !== rutaHoja)) {
    const x = await z.file(f)!.async('string'); z.file(f, sinCache(x));
  }
  z.file(rutaHoja, hoja = sinCache(hoja));
  // que Excel recalcule todo al abrir (Q, GSI, RMR, tipo, cobertura, código VG, lista de discontinuidades de la hoja 2)
  const wb = await z.file('xl/workbook.xml')!.async('string');
  z.file('xl/workbook.xml', wb.replace(/<calcPr([^>]*?)\/>/, (_m, a: string) => `<calcPr${a.replace(/ fullCalcOnLoad="\d"/, '')} fullCalcOnLoad="1"/>`));
  if (z.file('xl/calcChain.xml')) {
    z.remove('xl/calcChain.xml');
    const wr = await z.file('xl/_rels/workbook.xml.rels')!.async('string');
    z.file('xl/_rels/workbook.xml.rels', wr.replace(/<Relationship [^>]*Target="calcChain\.xml"[^>]*\/>/, ''));
    const ct0 = await z.file('[Content_Types].xml')!.async('string');
    z.file('[Content_Types].xml', ct0.replace(/<Override PartName="\/xl\/calcChain\.xml"[^>]*\/>/, ''));
  }
  if (foto) {
    const relsHoja = await z.file('xl/worksheets/_rels/sheet1.xml.rels')!.async('string');
    const dibRel = /Target="\.\.\/drawings\/([^"]+)"/.exec(relsHoja)?.[1] ?? 'drawing1.xml';
    const rutaDib = `xl/drawings/${dibRel}`, rutaRels = `xl/drawings/_rels/${dibRel}.rels`;
    let dib = await z.file(rutaDib)!.async('string');
    let rels = await z.file(rutaRels)!.async('string');
    const rId = 'rIdFotoLK';
    rels = rels.replace('</Relationships>', `<Relationship Id="${rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/foto_frontal_lk.jpeg"/></Relationships>`);
    z.file('xl/media/foto_frontal_lk.jpeg', foto.jpg);
    const ids = [...dib.matchAll(/<xdr:cNvPr id="(\d+)"/g)].map(m => +m[1]!);
    dib = dib.replace('</xdr:wsDr>', dibujos(r, geometria(hoja), foto, rId, Math.max(1000, ...ids) + 1) + '</xdr:wsDr>');
    z.file(rutaDib, dib); z.file(rutaRels, rels);
    const ct = await z.file('[Content_Types].xml')!.async('string');
    if (!/Extension="jpeg"/i.test(ct)) z.file('[Content_Types].xml', ct.replace('<Default ', '<Default Extension="jpeg" ContentType="image/jpeg"/><Default '));
  }
  return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

// ---------- V.G. armado en SharePoint (cuando el celular no tiene la plantilla) ----------
export interface DatosVG {
  rampa: string; // 'Sur' → la hoja coberturas usa la fórmula de la rampa Sur (la plantilla viene con la de Norte)
  celdas: Record<string, number | string | null>;
  foto: { b64: string; w: number; h: number } | null;
  lineas: { x1: number; y1: number; x2: number; y2: number; color: string; nombre: string }[];
  rotulos: { x: number; y: number; ang: number; texto: string }[];
}

/** Lo mismo que generarVG pero como datos: el flujo copia la plantilla de SharePoint y el script la llena
 *  (celdas, foto frontal y trazas como líneas de Excel que se pueden mover o borrar). Coordenadas de 0 a 1 sobre la foto. */
export function datosVG(r: Reporte, foto?: (FotoVG & { b64: string }) | null): DatosVG {
  const celdas: Record<string, number | string | null> = {};
  for (const [ref, v] of Object.entries(celdasVG(r))) celdas[ref] = Array.isArray(v) ? v.map(x => x.t).join('') : v;
  const out: DatosVG = { rampa: rampaDe(r), celdas, foto: foto ? { b64: foto.b64, w: foto.w, h: foto.h } : null, lineas: [], rotulos: [] };
  const t = foto?.trazas;
  if (!foto || !t?.segmentos.length) return out;
  const nx = (x: number) => Math.round(x / t.w * 10000) / 10000, ny = (y: number) => Math.round(y / t.h * 10000) / 10000;
  const segs = alargar(t.segmentos, t.w, t.h);
  const nombres = etiquetas(r.familias);
  for (const s of segs) {
    const pts = s.pts && s.pts.length > 1 ? s.pts : [[s.x1, s.y1], [s.x2, s.y2]] as [number, number][];
    const paso = Math.max(1, Math.ceil((pts.length - 1) / 12));
    const color = '#' + hex(colorFamilia(r.familias, s.familia));
    const nombre = nombres[s.familia]?.texto.split(':')[0] ?? '';
    for (let i = 0; i < pts.length - 1; i += paso) {
      const [a, b] = [pts[i]!, pts[Math.min(pts.length - 1, i + paso)]!];
      out.lineas.push({ x1: nx(a[0]), y1: ny(a[1]), x2: nx(b[0]), y2: ny(b[1]), color, nombre });
    }
  }
  for (const ro of rotulos(segs)) out.rotulos.push({ x: nx(ro.x), y: ny(ro.y), ang: Math.round(ro.ang), texto: nombres[ro.familia]?.texto ?? '' });
  return out;
}
