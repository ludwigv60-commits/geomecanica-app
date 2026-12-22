// ENVIAR MAPEO AL CAD DE GEOMECÁNICA: el flujo de Power Automate busca los levantamientos de Topografía (LEV) de esa fecha
// y los manda, junto con este mapeo, al proceso en la nube que dibuja el avance en "MAPEOS APLICATIVO NORTE/SUR.dwg"
// (08 Geomecánica/4. Plano geomecánico/año/mes). Si Topografía aún no levantó el frente, vuelve "AÚN NO DIBUJADA POR TOPOGRAFÍA".
import type { Reporte } from '../model';
import { calcular } from '../calc';
import { esCamara, rampaDe } from '../core/cobertura';
import { pk } from '../ia/autollenado';
import { laborBD } from './bdGeo';
import { nuevoAviso, type AvisoCAD } from './cadResultado';

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SETIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
export const RAIZ_LEV = '/Oficina Tecnica/Control de Proyectos/09 Topografía/TOPOGRAFIA MINA JUSTA/4-LEVANTAMIENTOS CAD';

const dos = (n: number) => String(n).padStart(2, '0');

/** Rutas de los LEV que pueden tener el frente de este mapeo: su turno y los 4 turnos siguientes
 *  (Topografía levanta después del disparo). Nombres de Topografía: LEV_dd_mm_aaD.dwg / LEV_dd_mm_aaN.dwg. */
export function rutasLev(fecha: string, turno: string): string[] {
  const [y, m, d] = fecha.split('-').map(Number);
  if (!y || !m || !d) return [];
  const out: string[] = [];
  let dia = new Date(Date.UTC(y, m - 1, d)), t = /noche|^n/i.test(turno) ? 'N' : 'D';
  for (let k = 0; k < 5; k++) {
    const nombre = `LEV_${dos(dia.getUTCDate())}_${dos(dia.getUTCMonth() + 1)}_${dos(dia.getUTCFullYear() % 100)}${t}`;
    const carpeta = `${RAIZ_LEV}/${MESES[dia.getUTCMonth()]}`;
    out.push(`${carpeta}/${nombre}.dwg`, `${carpeta}/${nombre}_2.dwg`);
    if (t === 'D') t = 'N'; else { t = 'D'; dia = new Date(dia.getTime() + 86400000); }
  }
  return out;
}

export interface PedidoCAD {
  id: string;
  mapeo: { labor: string; rampa: string | null; esCamara: boolean; pkRampa: number | null;
    desde: number | null; hasta: number | null; fecha: string; turno: string;
    rmr: number | null; tipo: string | null; estructuras: { tipo: string; dip: number; dd: number }[] };
  levs: string[];
  aviso: AvisoCAD;   // canal + clave para que el resultado vuelva cifrado a la app
}

export function pedidoCAD(r: Reporte): PedidoCAD {
  const c = calcular(r);
  const desde = pk(r.desde ?? '');
  let hasta = pk(r.hasta ?? '');
  if (hasta == null && desde != null && r.avance != null) hasta = Math.round((desde + r.avance) * 100) / 100;
  return {
    id: `cad${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    mapeo: {
      // cámara: su PK propio (0+00 en la rampa); la nube la busca en los ejes de Topografía por su nombre,
      // y si es nueva (Topografía aún no la tiene) arranca en el PK de la rampa del empalme
      labor: laborBD(r), rampa: rampaDe(r) || null, esCamara: esCamara(r), pkRampa: esCamara(r) ? pk(r.pkRampa ?? '') : null, desde, hasta,
      fecha: r.fecha, turno: /noche/i.test(r.turno) ? 'N' : 'D',
      rmr: c.rmrFinal != null ? Math.round(c.rmrFinal) : null, tipo: c.tipoFinal ?? null,
      estructuras: (r.familias ?? []).filter(f => f.dip != null && f.dipdir != null)
        .map(f => ({ tipo: f.abrev, dip: f.dip as number, dd: f.dipdir as number })),
    },
    levs: rutasLev(r.fecha, r.turno),
    aviso: nuevoAviso(),
  };
}

/** Lo que falta para poder dibujar (texto para el usuario) o null si está completo. */
export function faltaCAD(r: Reporte): string | null {
  if (!rampaDe(r)) return esCamara(r) ? 'Marque de qué rampa sale la cámara (Norte o Sur).' : 'Marque si es Rampa Norte o Rampa Sur.';
  if (esCamara(r) && !r.labor?.trim()) return 'Falta el nombre de la cámara (ej. CMC 677 NE).';
  const p = pedidoCAD(r).mapeo;
  if (p.desde == null) return 'Falta el PK "Desde".';
  if (p.hasta == null) return 'Falta el PK "Hasta" o el avance.';
  if (!r.fecha) return 'Falta la fecha del mapeo.';
  return null;
}
