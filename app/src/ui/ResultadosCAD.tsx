import { useEffect, useState } from 'react';
import { enviosCAD, revisarCAD, textoEnvio, type EnvioCAD } from '../export/cadResultado';

/** Resultado de los últimos envíos al CAD (se consulta solo cada 15 s mientras haya alguno esperando). */
export function ResultadosCAD({ tic }: { tic: number }) {
  const [lista, setLista] = useState<EnvioCAD[]>(() => enviosCAD());
  const [revisando, setRevisando] = useState(false);
  const revisar = async () => { setRevisando(true); try { setLista(await revisarCAD()); } finally { setRevisando(false); } };

  useEffect(() => { setLista(enviosCAD()); void revisar(); }, [tic]);
  const esperando = lista.some(e => !e.resultado);
  useEffect(() => {
    if (!esperando) return;
    const t = setInterval(() => { void revisar(); }, 15000);
    return () => clearInterval(t);
  }, [esperando]);

  const ultimos = lista.slice(-5).reverse();
  if (!ultimos.length) return null;
  return (
    <div className="aviso-envio" role="status" aria-live="polite">
      <p><b>📐 Resultado del envío al CAD</b></p>
      {ultimos.map(e => {
        const t = textoEnvio(e);
        return <p key={e.id}><b>{t.icono} {t.titulo}</b><br /><small>{t.detalle}</small></p>;
      })}
      {esperando && <button className="btn" disabled={revisando} onClick={() => void revisar()}>{revisando ? 'Revisando…' : '🔄 Revisar ahora'}</button>}
    </div>
  );
}
