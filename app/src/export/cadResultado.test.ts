import { describe, expect, it } from 'vitest';
import { descifrar, nuevoAviso, textoEnvio } from './cadResultado';

// cifrado hecho en Python (nube) con la misma receta: base64(iv12 | AES-GCM)
const CLAVE = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8=';
const CAJA = 'AAAAAAAAAAAAAAAAdZ7cupcWo59ryc1tOgCxu7cwIjJM7kIVoLz9zJq7FBQbFaf4ZdCUJhGzEIau7FNuizRvxjsENcYxxB9DJkAvkogBXW+z/XDAvuy9tHdOLbtnNRTY4zILYXrpNAe3HYT6lhUPJ3wQvolNNjZ7xHb7G+8wE0mVLDWB/o9pzQAa5784TX7wBw==';

describe('resultado CAD cifrado', () => {
  it('descifra lo que manda la nube', async () => {
    const r = await descifrar(CAJA, CLAVE);
    expect([r.estado, r.paso, r.mensaje]).toEqual(['NO_DIBUJADO', '3. Buscar el avance', 'AÚN NO DIBUJADA POR TOPOGRAFÍA']);
  });
  it('otra clave no abre', async () => {
    await expect(descifrar(CAJA, nuevoAviso().clave)).rejects.toBeTruthy();
  });
  it('canal al azar y textos', () => {
    const a = nuevoAviso(), b = nuevoAviso();
    expect(a.canal).toMatch(/^lkcad-[A-Za-z0-9]{20,}$/);
    expect(a.canal).not.toBe(b.canal);
    const e = { id: 'x', labor: 'RP Sur', desde: 1139.7, hasta: 1143, enviado: new Date().toISOString(), aviso: a };
    expect(textoEnvio(e).icono).toBe('⏳');
    expect(textoEnvio({ ...e, resultado: { estado: 'ERROR', paso: '2. Leer el levantamiento', mensaje: 'No se pudo abrir' } }).detalle).toMatch(/Paso: 2/);
  });
});
