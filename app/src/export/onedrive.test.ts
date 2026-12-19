import { afterEach, describe, expect, it, vi } from 'vitest';
import { enviarACarpeta, EnvioIncompleto, esFlujo, lotes, PuenteAntiguo, type ArchivoEnvio } from './onedrive';

const arch = (n: string, mb: number): ArchivoEnvio => ({ nombre: n, tipo: 'image/jpeg', datos: new Uint8Array(Math.round(mb * 1048576)).fill(7) });
const resp = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });

describe('envío a la carpeta OneDrive', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('reparte en correos de hasta 12 MB sin partir archivos', () => {
    const g = lotes([arch('a', 5), arch('b', 5), arch('c', 5), arch('d', 20), arch('e', 1)]);
    expect(g.map(x => x.map(a => a.nombre).join(''))).toEqual(['ab', 'c', 'd', 'e']);
  });
  it('manda los bytes exactos en base64 con carpeta y partes', async () => {
    const cuerpos: { carpeta: string; parte: number; partes: number; archivos: { nombre: string; b64: string }[] }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, o: RequestInit) => { cuerpos.push(JSON.parse(String(o.body))); return resp({ ok: true }); }));
    const a = arch('f.jpg', 0.01); a.datos[0] = 255; const c0 = () => cuerpos[0]!;
    expect(await enviarACarpeta('https://x/exec?k=1', 'MAPEOS NUEVA', 'RP 1', [a, arch('g', 12)])).toBe(2);
    expect(c0().carpeta).toBe('MAPEOS NUEVA');
    expect(cuerpos.map(c => `${c.parte}/${c.partes}`)).toEqual(['1/2', '2/2']);
    const b = Uint8Array.from(atob(c0().archivos[0]!.b64), c => c.charCodeAt(0));
    expect(b.length).toBe(a.datos.length); expect(b[0]).toBe(255);
  });
  it('detecta el puente sin actualizar', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => resp({ ok: false, error: 'formato' })));
    await expect(enviarACarpeta('u', '', 't', [arch('a', 0.01)])).rejects.toBeInstanceOf(PuenteAntiguo);
  });
  it('si se corta, devuelve solo lo que faltó', async () => {
    vi.useFakeTimers();
    let n = 0;
    vi.stubGlobal('fetch', vi.fn(async () => { n++; if (n >= 2) throw new TypeError('Failed to fetch'); return resp({ ok: true }); }));
    const p = enviarACarpeta('u', '', 't', [arch('a', 10), arch('b', 10), arch('c', 10)]).catch(e => e);
    await vi.runAllTimersAsync();
    const e = await p; vi.useRealTimers();
    expect(e).toBeInstanceOf(EnvioIncompleto);
    expect((e as EnvioIncompleto).faltan.flat().map(a => a.nombre)).toEqual(['b', 'c']);
    expect(n).toBe(3); // 1 ok + 1 falla + 1 reintento
  });
});

describe('flujo de Power Automate', () => {
  afterEach(() => vi.unstubAllGlobals());
  const F = 'https://abc.d3.environment.api.powerplatform.com:443/powerautomate/automations/direct/x/invoke?sig=1';
  it('reconoce la URL del flujo', () => { expect(esFlujo(F)).toBe(true); expect(esFlujo('https://script.google.com/macros/s/a/exec?k=1')).toBe(false); });
  it('acepta 202 sin cuerpo y manda JSON', async () => {
    const f = vi.fn(async (_u: string, _o: RequestInit) => new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', f);
    expect(await enviarACarpeta(F, 'MAPEOS LUDWIG', 't', [arch('a', 0.01)])).toBe(1);
    expect((f.mock.calls[0]![1].headers as Record<string, string>)['Content-Type']).toBe('application/json');
  });
  it('flujo apagado: avisa claro', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":{"code":"WorkflowTriggerIsNotEnabled"}}', { status: 400 })));
    const p = enviarACarpeta(F, '', 't', [arch('a', 0.01)]).catch(e => e);
    await vi.runAllTimersAsync(); const e = await p; vi.useRealTimers();
    expect((e as Error).message).toMatch(/apagado/);
  });
});

describe('cola sin señal', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('guarda lo que no salió y lo manda después', async () => {
    const mem = new Map<string, unknown>();
    vi.doMock('../store', () => ({ leerConfig: async (k: string) => mem.get(k), guardarConfig: async (k: string, v: unknown) => { mem.set(k, v); } }));
    const od = await import('./onedrive');
    await od.encolar('MAPEOS LUDWIG', 'RP', od.lotes([arch('a', 10), arch('b', 10)]));
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    vi.useFakeTimers(); const p1 = od.vaciarCola('u'); await vi.runAllTimersAsync(); expect(await p1).toBe(0); vi.useRealTimers();
    expect(await od.enCola()).toBe(1);
    const recibidos: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_u: string, o: RequestInit) => { recibidos.push(...JSON.parse(String(o.body)).archivos.map((a: { nombre: string }) => a.nombre)); return resp({ ok: true }); }));
    expect(await od.vaciarCola('u')).toBe(1);
    expect(recibidos).toEqual(['a', 'b']);
    expect(await od.enCola()).toBe(0);
  });
});
