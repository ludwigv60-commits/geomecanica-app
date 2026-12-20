import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import JSZip from 'jszip';
import { celdasVG, datosVG, destinoVG, destinoVGFlujo, generarVG, iniciales, normalizarNombre, textoDescripcion } from './vg';
import { reporte259 } from './export.test';

const PLANTILLA = process.env.LK_PLANTILLA_VG ?? '/mnt/project-files/reporte-vg/plantilla_VG_PRIVADO.xlsx';

describe('V.G. Marcobre', () => {
  it('nombres y carpeta como en Registro de mapeos', () => {
    const r = { ...reporte259(), rampa: 'Norte' as const, fecha: '2026-12-16', turno: 'Día' as const };
    const d = destinoVG(r);
    expect(d.carpeta).toBe('5. Mapeos/Registro de mapeos/2026/12. Diciembre/RAMPA NORTE');
    expect(d.xlsx).toBe('V.G. RP NORTE  16_12_2026,  Turno Dia {N}.xlsx');
    expect(d.foto).toBe('RP NORTE  16_12_2026,  Turno Dia {N}.jpeg');
    const c = destinoVG({ ...r, labor: 'cma-579se', tipoLabor: 'CAMARA', fecha: '2026-09-03', turno: 'Noche' });
    expect(c.carpeta).toBe('5. Mapeos/Registro de mapeos/2026/09. Setiembre/CMA 579 SE');
    expect(c.xlsx).toBe('V.G. CMA 579 SE  03_09_2026,  Turno Noche {N}.xlsx');
  });
  it('limpia lo escrito sin cambiar la labor', () => {
    expect(normalizarNombre(' Cámara 587 ')).toBe('CAMARA 587');
    expect(normalizarNombre('CMC587NE')).toBe('CMC 587 NE');
    expect(iniciales('Kenyu Prudencio')).toBe('KP'); expect(iniciales('Luis Campos (Systra)')).toBe('LC');
  });
  it('celdas con los datos del mapeo; la estación la pone el flujo', () => {
    const v = celdasVG({ ...reporte259(), rampa: 'Norte' as const });
    expect(v.A10).toBe(924.7); expect(v.C10).toBe(928.7); expect(v.Q10).toBeNull(); expect(v.E8).toBe('RAMPA NORTE');
  });
  it('destino para el flujo: PDF AESA junto al V.G.; en cámaras la labor la pone la BD', () => {
    const rp = { ...reporte259(), rampa: 'Norte' as const, tipoLabor: 'RAMPA' as const, labor: 'Rampa Norte', fecha: '2026-12-16', turno: 'Día' as const };
    const a = destinoVGFlujo(rp);
    expect(a.pdf).toBe('RP NORTE  16_12_2026,  Turno Dia {N}.pdf');
    expect(a.xlsx).toBe('V.G. RP NORTE  16_12_2026,  Turno Dia {N}.xlsx');
    expect(a.carpeta).toBe('5. Mapeos/Registro de mapeos/2026/12. Diciembre/RAMPA NORTE');
    const cm = destinoVGFlujo({ ...rp, tipoLabor: 'CAMARA' as const, labor: 'cmc-702' });
    expect(cm.carpeta).toBe('5. Mapeos/Registro de mapeos/2026/12. Diciembre/{LABOR}');
    expect(cm.pdf).toBe('{LABOR}  16_12_2026,  Turno Dia {N}.pdf');
    expect(cm.xlsx).toBe('V.G. {LABOR}  16_12_2026,  Turno Dia {N}.xlsx');
  });
  it('describe las estructuras como la supervisión ("03 familias … y 1 falla")', () => {
    const r = { ...reporte259(), familias: [{ abrev: 'SD', dip: 74, dipdir: 40 }, { abrev: 'SD', dip: 35, dipdir: 300 }, { abrev: 'SD', dip: 48, dipdir: 230 }, { abrev: 'F', dip: 62, dipdir: 50 }] };
    const t = textoDescripcion(r).map(x => x.t).join('');
    expect(t).toContain('Presenta 03 familias de discontinuidades y 1 falla:');
    expect(t).toContain('F1: 62°/050°, Falla');
  });
  it.skipIf(!existsSync(PLANTILLA))('llena la plantilla real con foto y trazas editables', async () => {
    const r = { ...reporte259(), rampa: 'Norte' as const, familias: [{ abrev: 'SD', dip: 75, dipdir: 40 }, { abrev: 'SD', dip: 35, dipdir: 300 }, { abrev: 'F', dip: 62, dipdir: 50 }] };
    const jpg = new Uint8Array(readFileSync('/tmp/vg/foto.jpg'));
    const trazas = { w: 1600, h: 1200, segmentos: [
      { x1: 300, y1: 100, x2: 900, y2: 1100, ang: 0, largo: 1100, familia: 0 },
      { x1: 200, y1: 900, x2: 1400, y2: 700, ang: 0, largo: 1200, familia: 1 },
      { x1: 1100, y1: 50, x2: 1500, y2: 1150, ang: 0, largo: 1150, familia: 2 }] };
    const out = await generarVG(r, readFileSync(PLANTILLA), { jpg, w: 1600, h: 1200, trazas });
    writeFileSync('/tmp/vg/salida.xlsx', out);
    const z = await JSZip.loadAsync(out);
    const d = await z.file('xl/drawings/drawing1.xml')!.async('string');
    expect(d.match(/name="Traza /g)!.length).toBe(3);
    expect(d).toContain('textlink="Hoja4!A4"'); expect(d).toContain('textlink="Hoja4!A18"');
    expect(z.file('xl/calcChain.xml')).toBeNull();
  });
  it('datos para llenar la plantilla en SharePoint: celdas en texto, trazas de 0 a 1 y rótulos', () => {
    const r = { ...reporte259(), rampa: 'Norte' as const, familias: [{ abrev: 'SD', dip: 75, dipdir: 40 }, { abrev: 'F', dip: 62, dipdir: 50 }] };
    const trazas = { w: 1600, h: 1200, segmentos: [
      { x1: 300, y1: 100, x2: 900, y2: 1100, ang: 0, largo: 1100, familia: 0 },
      { x1: 1100, y1: 50, x2: 1500, y2: 1150, ang: 0, largo: 1150, familia: 1 }] };
    const d = datosVG(r, { jpg: new Uint8Array(), b64: 'AAAA', w: 800, h: 600, trazas });
    expect(typeof d.celdas.A28).toBe('string'); expect(d.celdas.A28).toContain('D1: 75°/040°');
    expect(d.celdas.A10).toBe(924.7);
    expect(d.lineas.length).toBeGreaterThanOrEqual(2);
    for (const l of d.lineas) for (const v of [l.x1, l.y1, l.x2, l.y2]) { expect(v).toBeGreaterThanOrEqual(-0.01); expect(v).toBeLessThanOrEqual(1.01); }
    expect(d.lineas.some(l => l.color === '#FF2A2A')).toBe(true);
    expect(d.rotulos.map(x => x.texto.split(':')[0])).toEqual(expect.arrayContaining(['D1', 'F1']));
    expect(datosVG(r, null).foto).toBeNull();
  });
  it('como los V.G. llenados a mano: juntas x/y/z, RQD por Jv y PK de cobertura de la cámara', () => {
    const v = celdasVG({ ...reporte259(), rampa: 'Norte' as const, jv: 20 });
    expect([v.Q11, v.Q12, v.Q13]).toEqual([7, 7, 6]); expect(v.C17).toBe(49);
    expect(v.E10).toBeUndefined();
    const w = celdasVG({ ...reporte259(), rampa: 'Sur' as const, labor: 'CMA 700 SW', tipoLabor: 'CAMARA' as const, desde: '9.6', hasta: '14', pkRampa: '1112.3', jv: 22 });
    expect([w.Q11, w.Q12, w.Q13]).toEqual([8, 7, 7]); expect(w.C17).toBe(42.4);
    expect(w.A10).toBe(9.6); expect(w.E10).toBe(1112.3); expect(w.F10).toBe(1112.3);
    expect(datosVG({ ...reporte259(), rampa: 'Sur' as const }, null).rampa).toBe('Sur');
  });
});
