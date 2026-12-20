import { describe, expect, it } from 'vitest';
import { mismaLabor, primeraLabor, parsearLabor, sugerirLabor } from './labores';

const conocidas = ['CMA 579 SE', 'CMA 652 SW', 'CMC 681 NE', 'CME 614 SE', 'RP Norte', 'Rampa Sur'];
describe('reconocer labor', () => {
  it('lee tipo, número y orientación', () => {
    expect(parsearLabor('cma-579se')).toEqual({ tipo: 'CMA', num: 579, orient: 'SE' });
    expect(parsearLabor('Cámara 587')).toEqual({ tipo: '', num: 587, orient: '' });
  });
  it('avisa cuando se parece a una conocida', () => {
    expect(sugerirLabor('CAMARA 579', conocidas)).toBe('CMA 579 SE');
    expect(sugerirLabor('CMA 650 SW', conocidas)).toBe('CMA 652 SW');
    expect(sugerirLabor('cmc681', conocidas)).toBe('CMC 681 NE');
  });
  it('no avisa si ya es conocida, si es rampa o si es nueva de verdad', () => {
    expect(sugerirLabor('cma 579 se', conocidas)).toBeNull();
    expect(sugerirLabor('AMPA SUR', conocidas)).toBeNull();
    expect(sugerirLabor('CRA 760 NW', conocidas)).toBeNull();
    expect(sugerirLabor('CMA 652 NE', conocidas)).toBeNull(); // otra orientación: es otra cámara
  });
  it('misma labor escrita distinto: se queda el primer nombre', () => {
    expect(mismaLabor('CMC 702', 'CMC 702 SW')).toBe(true);
    expect(mismaLabor('Cámara 702', 'cmc-702sw')).toBe(true);
    expect(mismaLabor('CMA 702', 'CMC 702')).toBe(false);
    expect(mismaLabor('CMA 652 NE', 'CMA 652 SW')).toBe(false);
    expect(mismaLabor('RP Norte', 'RP Sur')).toBe(false);
    expect(primeraLabor('CMC 702 SW', ['CMA 579 SE', 'CMC 702'])).toBe('CMC 702');
    expect(primeraLabor('CMB 726 NE', ['CMC 702'])).toBe('CMB 726 NE');
  });
});
