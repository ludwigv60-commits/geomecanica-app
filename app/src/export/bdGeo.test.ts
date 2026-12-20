import { describe, expect, it } from 'vitest';
import { filaBD, laborBD } from './bdGeo';
import { reporte259 } from './export.test';

describe('BD-GEOMECÁNICA', () => {
  it('rampa: RP Norte, nivel 721, PK en metros, estructuras en orden', () => {
    const r = { ...reporte259(), rampa: 'Norte' as const, familias: [{ abrev: 'SD', dip: 75, dipdir: 40 }, { abrev: 'F', dip: 62, dipdir: 50 }] };
    const f = filaBD(r);
    expect(f['Labor']).toBe('RP Norte'); expect(f['Zona']).toBe('Norte'); expect(f['Nivel']).toBe(721);
    expect(f['Progresiva - Desde']).toBe(924.7); expect(f['Progresiva - Hasta']).toBe(928.7);
    expect([f['Buzamiento (Familia 1)'], f['/D. Buz (Familia 1)'], f['Descripcion (Familia 1)']]).toEqual([75, 40, 'SD']);
    expect(f['Descripcion (Familia 2)']).toBe('Falla');
    expect(f['LLENADO']).toBe('APLICATIVO'); expect(f['Estación']).toBeUndefined(); expect(f['PROYECTADO SYSTRA']).toBeUndefined();
  });
  it('cámara: con su nombre', () => {
    expect(laborBD({ ...reporte259(), labor: 'CMA 579 SE', tipoLabor: 'CAMARA', rampa: 'Norte' })).toBe('CMA 579 SE');
  });
});
