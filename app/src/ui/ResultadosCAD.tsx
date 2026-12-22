import { useEffect, useState } from 'react';
import { enviosCAD, quitarEnvioCAD, revisarCAD, textoEnvio, visibles, type EnvioCAD } from '../export/cadResultado';

/** Resultado de los envíos al CAD (se consulta cada 15 s mientras haya alguno esperando).
 *  Lo DIBUJADO se ve 1 minuto y se quita; quedan los pendientes, los no dibujados y los errores, con botón para reenviar. */
export function ResultadosCAD({ tic, reenviar }: { tic: number; reenviar: (e: EnvioCAD) => Promise<void> }) {
  const [lista, setLista] = useState<EnvioCAD[]>(() => enviosCAD());
  const [revisando, setRevisando] = useState(false);
  const [reenviando, setReenviando] = useState<string | null>(null);
  const [, setReloj] = useState(0);
  const revisar = async () => { setRevisando(true); try { setLista(await revisarCAD()); } finally { setRevisando(false); } };

  useEffect(() => { setLista(enviosCAD()); void revisar(); }, [tic]);
  const esperando = lista.some(e => !e.resultado);
  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(() => { void revisar(); }, 15000);
    return () => clearInterval(t);
  }, [esperando]);
  const vis = visibles(lista);
  const hayOk = vis.some(e => e.resultado?.estado === 'OK');
  useEffect(() => {                       // para quitar lo dibujado al pasar el minuto
    if (!hayOk) return;
    const t = setInterval(() => setReloj(x => x + 1), 5000);
    return () => clearInterval(t);
  }, [hayOk]);

  const ultimos = vis.slice(-5).reverse();
  if (!ultimos.length) return null;
  return (
    <div className="aviso-envio" role="status" aria-live="polite">
      <p><b>📐 Resultado del envío al CAD</b></p>
      {ultimos.map(e => {
        const t = textoEnvio(e);
        const puedeReenviar = e.resultado ? e.resultado.estado !== 'OK' : t.icono === '⚠️';
        return <div key={e.id}>
          <p><b>{t.icono} {t.titulo}</b><br /><small>{t.detalle}</small></p>
          {puedeReenviar && <div className="fila-botones">
            <button className="btn" disabled={reenviando != null} onClick={async () => {
              setReenviando(e.id);
              try { await reenviar(e); setLista(enviosCAD()); } finally { setReenviando(null); }
            }}>{reenviando === e.id ? 'Reenviando…' : '🔁 Volver a enviar'}</button>
            <button className="btn" disabled={reenviando != null} onClick={() => { quitarEnvioCAD(e.id); setLista(enviosCAD()); }}>🗑️ Eliminar</button>
          </div>}
        </div>;
      })}
      {esperando && <button className="btn" disabled={revisando} onClick={() => void revisar()}>{revisando ? 'Revisando…' : '🔄 Revisar ahora'}</button>}
    </div>
  );
}
