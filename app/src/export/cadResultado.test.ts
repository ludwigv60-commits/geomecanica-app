import { describe, expect, it } from 'vitest';
import { anotarEnvioCAD, descifrar, enviosCAD, nuevoAviso, pedidoReenvio, quitarEnvioCAD, textoEnvio, visibles, type EnvioCAD } from './cadResultado';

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

describe('lista de resultados', () => {
  const base = { labor: 'RP Sur', desde: 1, hasta: 2, enviado: '2026-12-22T18:00:00Z', aviso: { canal: 'c', clave: 'k' } };
  it('lo DIBUJADO se ve 1 minuto; pendientes y no dibujados se quedan', () => {
    const ok: EnvioCAD = { ...base, id: 'a', resultado: { estado: 'OK' }, recibido: '2026-12-22T18:01:00Z' };
    const no: EnvioCAD = { ...base, id: 'b', resultado: { estado: 'NO_DIBUJADO' }, recibido: '2026-12-22T18:01:00Z' };
    const esp: EnvioCAD = { ...base, id: 'c' };
    expect(visibles([ok, no, esp], Date.parse('2026-12-22T18:01:30Z')).map(e => e.id)).toEqual(['a', 'b', 'c']);
    expect(visibles([ok, no, esp], Date.parse('2026-12-22T18:02:30Z')).map(e => e.id)).toEqual(['b', 'c']);
  });
  it('reenvío = otro id y otra clave, mismo mapeo', () => {
    const p = { id: 'cadx', aviso: nuevoAviso(), mapeo: { labor: 'RP Sur' } };
    const q = pedidoReenvio(p);
    expect(q.id).not.toBe(p.id); expect(q.aviso.clave).not.toBe(p.aviso.clave); expect(q.mapeo).toEqual(p.mapeo);
  });
});

describe('eliminar de la lista', () => {
  it('quita solo ese envío', () => {
    const m = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: k => { m.delete(k); }, clear: () => m.clear(), key: () => null, length: 0 } as Storage;
    const e = (id: string): EnvioCAD => ({ id, labor: 'CMC 702 SW', desde: 4, hasta: 8, enviado: new Date().toISOString(), aviso: { canal: 'c', clave: 'k' } });
    anotarEnvioCAD(e('a')); anotarEnvioCAD(e('b'));
    quitarEnvioCAD('a');
    expect(enviosCAD().map(x => x.id)).toEqual(['b']);
  });
});
