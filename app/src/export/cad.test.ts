import { describe, expect, it } from 'vitest';
import { faltaCAD, pedidoCAD, rutasLev } from './cad';
import { nuevoReporte, type Reporte } from '../model';

describe('rutasLev', () => {
  it('su turno y los 4 siguientes, con cambio de mes', () => {
    const r = rutasLev('2026-11-30', 'Noche').filter(x => !x.includes('_2.dwg')).map(x => x.split('/').slice(-2).join('/'));
    expect(r).toEqual(['NOVIEMBRE/LEV_30_11_26N.dwg', 'DICIEMBRE/LEV_01_12_26D.dwg', 'DICIEMBRE/LEV_01_12_26N.dwg',
      'DICIEMBRE/LEV_02_12_26D.dwg', 'DICIEMBRE/LEV_02_12_26N.dwg']);
  });
});

describe('pedidoCAD', () => {
  const base = { ...nuevoReporte(), fecha: '2026-12-03', turno: 'Día', desde: '9.1', hasta: '13.3' } as Reporte;
  it('cámara: manda su rampa, que es cámara y el PK del empalme', () => {
    const r = { ...base, labor: 'CME 614 SE', tipoLabor: 'CAMARA', rampa: 'Norte', pkRampa: '1046.5' } as Reporte;
    const m = pedidoCAD(r).mapeo;
    expect([m.rampa, m.esCamara, m.pkRampa, m.desde, m.hasta]).toEqual(['Norte', true, 1046.5, 9.1, 13.3]);
    expect(faltaCAD(r)).toBeNull();
  });
  it('cámara sin rampa: pide marcarla', () => {
    const r = { ...base, labor: 'CME 614 SE', tipoLabor: 'CAMARA', rampa: '' } as Reporte;
    expect(faltaCAD(r)).toMatch(/de qué rampa/);
  });
});
