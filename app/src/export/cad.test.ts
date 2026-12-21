import { describe, expect, it } from 'vitest';
import { rutasLev } from './cad';

describe('rutasLev', () => {
  it('su turno y los 4 siguientes, con cambio de mes', () => {
    const r = rutasLev('2026-11-30', 'Noche').filter(x => !x.includes('_2.dwg')).map(x => x.split('/').slice(-2).join('/'));
    expect(r).toEqual(['NOVIEMBRE/LEV_30_11_26N.dwg', 'DICIEMBRE/LEV_01_12_26D.dwg', 'DICIEMBRE/LEV_01_12_26N.dwg',
      'DICIEMBRE/LEV_02_12_26D.dwg', 'DICIEMBRE/LEV_02_12_26N.dwg']);
  });
});
