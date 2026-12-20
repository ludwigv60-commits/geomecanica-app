// BD-GEOMECÁNICA: la fila que el mapeo agrega a la tabla BDMAPEO (hoja BDatos) de
// "08 Geomecánica/5. Mapeos/BD_Mapeos_Geomecanicos.xlsx". Las claves son los encabezados de la tabla, tal cual.
// Solo van las columnas que se escriben a mano en la base; las de fórmula (Mes, Cod_Mapeo, Long. de celda, RMR, Tipo de Roca,
// Calidad, Q, Q', pernos/shotcrete/horas) las calcula el propio Excel. LLENADO = "APLICATIVO" para saber de dónde vino y
// poder borrarla si hay un error. Si se reenvía la misma labor con el mismo PK desde–hasta, el script reemplaza esa fila.
import type { Reporte } from '../model';
import type { Zona } from '../core/rmr';
import { calcular } from '../calc';
import { esCamara, rampaDe } from '../core/cobertura';
import { pk } from '../ia/autollenado';

export type FilaBD = Record<string, string | number | null>;
const DESCRIPCION: Record<string, string> = { SD: 'SD', F: 'Falla', V: 'Veta', C: 'Contacto' };
/** Nivel de cada rampa como lo pone la base (Norte 721, Sur 798). */
export const NIVEL: Record<string, number> = { Norte: 721, Sur: 798 };

/** Nombre de la labor como en la base: rampas "RP Norte"/"RP Sur"; cámaras con su nombre. */
export function laborBD(r: Reporte): string {
  const rp = rampaDe(r);
  if (!esCamara(r) && rp) return `RP ${rp}`;
  return (r.labor || '').trim();
}
/** Zona que manda: la de menor RMR (si empatan, la corona). */
export function zonaQueManda(r: Reporte): Zona {
  const c = calcular(r).zonas, orden: Zona[] = ['CORONA', 'HI', 'HD'];
  return orden.reduce((m, z) => ((c[z].total ?? 999) < (c[m].total ?? 999) ? z : m), 'CORONA' as Zona);
}
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

export function filaBD(r: Reporte): FilaBD {
  const c = calcular(r), z = zonaQueManda(r), p = r.rmr[z] ?? {}, q = r.q[z] ?? {};
  const rp = rampaDe(r);
  let desde = pk(r.desde ?? ''), hasta = pk(r.hasta ?? '');
  if (hasta == null && desde != null && r.avance != null) hasta = Math.round((desde + r.avance) * 10) / 10;
  const f: FilaBD = {
    'Fecha': r.fecha || null,
    'Empresa': 'AESA',
    'Zona': rp || null,
    'Labor': laborBD(r),
    // 'Estación' y 'PROYECTADO SYSTRA' los pone el script en la base: Estación = la siguiente de esa labor;
    // PROYECTADO = tipo de roca que Systra proyecta para ese PK (tabla privada, no va en el código público).
    'Turno': r.turno || null,
    'Supervisor Geomecanico': r.supervisor || null,
    'Nivel': rp ? NIVEL[rp] ?? null : null,
    'Litologia': r.litologia?.[z] || r.litologia?.CORONA || r.litologia?.HI || r.litologia?.HD || null,
    'Progresiva - Desde': desde,
    'Progresiva - Hasta': hasta,
    'Resistencia a la compresión uniaxial (MPa)': num(p.ucs),
    'RQD': num(p.rqd),
    'Espaciamiento de discontinuidades (m)': num(p.espaciamiento),
    'Persistencia': num(p.persistencia),
    'Abertura': num(p.abertura),
    'Rugosidad': num(p.rugosidad),
    'Relleno': num(p.relleno),
    'Alteración': num(p.alteracion),
    'Agua subterránea': num(p.agua),
    'Orientación': num(r.ajuste[z]),
    'RQD (RQD)': c.rqd != null ? Math.round(c.rqd * 10) / 10 : null,
    'Número de discontinuidades (Jn)': num(q.jn),
    'Número de rugosidad (Jr)': num(q.jr),
    'Número de alteración (Ja)': num(q.ja),
    'Número de agua subterránea (Jw)': num(q.jw),
    'Factor de reducción de esfuerzos (SRF)': num(q.srf),
    'LLENADO': 'APLICATIVO',
    // no son columnas de la base: el script los usa para el tipo proyectado de Systra de una cámara (PK de la rampa en el empalme)
    '_rampa': rp || null,
    '_pkRampa': esCamara(r) ? pk(r.pkRampa ?? '') : null,
  };
  // estructuras: hasta 5, cada una con buzamiento, dirección de buzamiento y su abreviatura
  (r.familias ?? []).filter(x => x.dip != null && x.dipdir != null).slice(0, 5).forEach((x, i) => {
    f[`Buzamiento (Familia ${i + 1})`] = x.dip;
    f[`/D. Buz (Familia ${i + 1})`] = x.dipdir;
    f[`Descripcion (Familia ${i + 1})`] = DESCRIPCION[x.abrev] ?? x.abrev;
  });
  return f;
}
