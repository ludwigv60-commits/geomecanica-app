import { describe, expect, it } from 'vitest';
import { nombreAesa, nombreModelo } from './modelo';
import type { Reporte } from '../model';

const r = (o: Partial<Reporte>) => ({ labor: '', desde: '', hasta: '', ...o }) as Reporte;
describe('nombre de los archivos en la carpeta', () => {
  it('rampa: labor + FRENTE + PK inicio a PK final', () =>
    expect(nombreModelo(r({ labor: 'Rampa norte', desde: '1130', hasta: '1133.4' }), 'pdf')).toBe('RAMPA NORTE FRENTE PK 1130 a 1133.4 MODELO MARCOBRE.pdf'));
  it('cámara: rampa + cámara + PK', () =>
    expect(nombreModelo(r({ labor: 'CMC 570', tipoLabor: 'CAMARA', rampa: 'Norte', desde: '0+00', hasta: '0+03.5' }), 'xlsx')).toBe('RAMPA NORTE CMC 570 PK 0+00 a 0+03.5 MODELO MARCOBRE.xlsx'));
  it('formato AESA lleva otro nombre', () =>
    expect(nombreAesa(r({ labor: 'Rampa norte', desde: '1130', hasta: '1133.4' }), 'pdf')).toBe('RAMPA NORTE FRENTE PK 1130 a 1133.4 FORMATO AESA.pdf'));
});
