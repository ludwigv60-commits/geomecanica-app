import { RAMPAS, cobertura, esCamara, rampaDe } from '../core/cobertura';
import { claveLabor } from '../ia/historial-bd';
import { avisosCoherencia, encajarTipo } from '../ia/coherencia';
import { NumIn } from './NumIn';
import { enLista, riesgoPropuesto } from '../ia/riesgo';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ABREVS, ITEMS_VERIF, migrar, type Familia, type Listas, type Reporte, type Verif } from '../model';
import { rqdDesdeJv } from '../core/rqd';
import { completar, jvDeFamilias, pk } from '../ia/autollenado';
import { ponerTinta, tinta, type Tinta } from '../export/tinta';
import { OPCIONES_SOST, marcasAuto, textoZonasPerno } from '../export/datos';
import { AJUSTES_ORIENTACION, DATO_MEDIDO, NOMBRE_ZONA, PARAMETROS, TIPOS, ZONAS, puntajeDeDato, puntajeMax, type ParamId, type Parametro, type Zona } from '../core/rmr';
import { JA, JN, JR, JW, SRF, claseQ, type OpcionQ } from '../core/q';
import { calcular } from '../calc';
import { FotoIA } from './FotoIA';
import { Medidor } from './Medidor';
import { consejos } from '../ia/sugerencias';
import { redactarCondicion } from '../ia/redaccion';
import { textoFamilia } from '../ia/anotacion';
import type { ArchivoEnvio } from '../export/onedrive';
import { bytesDeDataUrl, entregar, entregarVarios, nombreArchivo, MIME_JPG, MIME_PDF, MIME_XLSX } from '../export/compartir';
import { aSvg, vistaSeccion } from '../export/croquis';
import { PlantaEditable } from './PlantaEditable';
import { ResultadosCAD } from './ResultadosCAD';
import { vistaEstereo } from '../export/estereo';
import { Visor3D } from './Visor3D';
import { analizarCunas, resumen as resumenCunas, vistaCunas } from '../export/cunas2d';
import { aplicarPlantilla, plantillaTipo, revisarTipo } from '../ia/plantilla-roca';
import type { TipoRoca } from '../core/rmr';
import { SECCIONES, SECCION_OTRA, seccionDe, seccionPorId } from '../core/sostenimiento';


type Props = { inicial: Reporte; listas: Listas; historial: Reporte[]; onGuardar: (r: Reporte) => Promise<void>; onSalir: () => void; onBase?: () => void; modoInicial?: 'campo' | 'detalle'; textoGuardado?: string; onEnviar?: (r: Reporte) => void };

export function Editor({ inicial, listas, historial, onGuardar, onSalir, onBase, modoInicial, textoGuardado = 'Guardado en el celular', onEnviar }: Props) {
  const [msgBase, setMsgBase] = useState<string | null>(null);
  const [midiendo, setMidiendo] = useState<number | null>(null);
  const [enCadena, setEnCadena] = useState(false); // medir pendientes en orden
  const [r, setR] = useState<Reporte>(() => migrar(inicial));
  const [abierta, setAbierta] = useState<string | null>(inicial.labor ? null : 'cab');
  const [mismoEnZonas, setMismo] = useState(true);
  const [estado, setEstado] = useState('Guardado');
  const [modo, setModo] = useState<'campo' | 'detalle'>(modoInicial ?? (inicial.importado ? 'detalle' : 'campo'));
  const [paso, setPaso] = useState(0);
  const [midiendoAz, setMidiendoAz] = useState(false);
  const [errFam, setErrFam] = useState<Record<number, string | null>>({});
  const [errAz, setErrAz] = useState(false);
  const c = useMemo(() => calcular(r), [r]);
  const riesgoIA = useMemo(() => { const x = riesgoPropuesto(r); return x ? { ...x, opcion: enLista(x.nivel, listas.riesgos) } : null; }, [r, listas.riesgos]);
  // Si el campo está vacío (o lo llenó la IA), se llena solo con el nivel que sale del análisis.
  useEffect(() => {
    const o = riesgoIA?.opcion; if (!o || r.importado) return;
    const deIA = !r.nivelRiesgo || (r.sugeridos ?? []).includes('nivelRiesgo');
    if (deIA && r.nivelRiesgo !== o) setR(p => ({ ...p, nivelRiesgo: o, sugeridos: [...new Set([...(p.sugeridos ?? []), 'nivelRiesgo'])] }));
  }, [riesgoIA?.opcion]); // eslint-disable-line react-hooks/exhaustive-deps
  const avisos = useMemo(() => [...avisosCoherencia(r, historial), ...consejos(r, c, historial)], [r, c, historial]);
  const jvFam = jvDeFamilias(r.familias);
  // Autollenado: Hasta = Desde + Avance; Jv, RQD, espaciamiento y Jn desde las familias (si están vacíos o los llenó la app).
  useEffect(() => {
    if (r.importado) return;
    setR(p => encajarTipo(completar(p, { soloDerivados: true }), historial));
  }, [r.desde, r.avance, r.jv, r.rqdManual, JSON.stringify(r.familias)]); // eslint-disable-line react-hooks/exhaustive-deps
  // Al cambiar el RMR, el Q o el tipo de roca (en cualquier ventana), el sostenimiento y la condición que puso
  // la app se rehacen solos; lo escrito a mano no se toca.
  useEffect(() => {
    if (r.importado) return;
    setR(p => completar(p));
  }, [c.rmrFinal, c.tipoFinal, c.zonas.CORONA.q, r.tipoGeologo]); // eslint-disable-line react-hooks/exhaustive-deps
  const primera = useRef(true);

  // Autoguardado: cada cambio se escribe en el celular a los 400 ms.
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    setEstado('Guardando…');
    const t = setTimeout(() => onGuardar(r).then(() => setEstado(textoGuardado), e => setEstado(`No se guardó: ${(e as Error)?.message ?? e}`)), 400);
    return () => clearTimeout(t);
  }, [r]);

  const quitar = (p: Reporte, clave: string) => (p.sugeridos?.includes(clave) ? p.sugeridos.filter(x => x !== clave) : p.sugeridos);
  const set = <K extends keyof Reporte>(k: K, v: Reporte[K]) => setR(p => ({ ...p, [k]: v, sugeridos: quitar(p, String(k)) }));
  const sug = (clave: string) => (r.sugeridos?.includes(clave) ? ' sug' : '');
  const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));

  const ponerRmr = (z: Zona, id: ParamId, v: number) => setR(p => {
    const zs = mismoEnZonas ? ZONAS : [z];
    const rmr = { ...p.rmr };
    for (const zz of zs) rmr[zz] = { ...rmr[zz], [id]: v };
    return { ...p, rmr, sugeridos: quitar(p, `rmr.${id}`) };
  });
  // Dato medido escrito a mano (ej. RQD 10 %): se guarda aparte del puntaje. `pts` = puntaje que le toca por la tabla del formato.
  const ponerDato = (z: Zona, id: ParamId, dato: number | null, pts?: number) => setR(p => {
    const zs = mismoEnZonas ? ZONAS : [z];
    const rmr = { ...p.rmr }, rd: NonNullable<Reporte['rmrDato']> = { ...(p.rmrDato ?? {}) };
    for (const zz of zs) {
      const d = { ...(rd[zz] ?? {}) }; if (dato == null) delete d[id]; else d[id] = dato; rd[zz] = d;
      if (pts != null) rmr[zz] = { ...rmr[zz], [id]: pts };
    }
    // el RQD medido es también el que entra al Q y al formato
    const previo = p.rmrDato?.[z]?.rqd;
    return { ...p, rmr, rmrDato: rd, ...(id !== 'rqd' ? {} : dato != null ? { rqdManual: dato } : previo != null && p.rqdManual === previo ? { rqdManual: null } : {}), sugeridos: quitar(p, `rmr.${id}`) };
  });
  const ponerAjuste = (z: Zona, v: number) => setR(p => {
    const a = { ...p.ajuste };
    for (const zz of mismoEnZonas ? ZONAS : [z]) a[zz] = v;
    return { ...p, ajuste: a, sugeridos: quitar(p, 'ajuste') };
  });
  const ponerQ = (z: Zona, k: 'jn' | 'jr' | 'ja' | 'jw' | 'srf', v: number) => setR(p => {
    const q = { ...p.q };
    for (const zz of mismoEnZonas ? ZONAS : [z]) q[zz] = { ...q[zz], [k]: v };
    return { ...p, q, sugeridos: quitar(p, `q.${k}`) };
  });

  const listo = {
    cab: !!(r.labor && r.desde && r.avance != null && r.azimut != null),
    fotos: (r.fotos ?? []).some(f => f.zona === 'FRENTE'),
    rmr: ZONAS.every(z => c.zonas[z].total != null),
    q: ZONAS.every(z => c.zonas[z].q != null),
    est: r.familias.length > 0 && r.familias.every(f => f.dip != null && f.dipdir != null) && ZONAS.every(z => !!r.litologia[z]),
    cond: !!r.condicion.trim(),
    sos: r.sostenimiento.length > 0,
    fir: r.firmas.some(f => f.nombre),
  };
  const hechos = Object.values(listo).filter(Boolean).length, totalPasos = Object.keys(listo).length;
  const ir = (id: string) => { setAbierta(id); setTimeout(() => document.getElementById(`sec-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const cols = mismoEnZonas ? 'minmax(0,1fr)' : 'repeat(3, minmax(0,1fr))'; // el nombre del parámetro va arriba y los desplegables a todo el ancho (en el celular no se cortan)
  const toggleZonas = (
    <label className="interruptor"><input type="checkbox" checked={mismoEnZonas} onChange={e => setMismo(e.target.checked)} />
      Mismo valor en H.I., Corona y H.D.</label>
  );

  const quitarFamilia = (i: number) => setR(p => ({
    ...p, familias: p.familias.filter((_, j) => j !== i),
    // Las trazas de esa estructura se borran y las demás conservan su estructura.
    fotos: (p.fotos ?? []).map(f => f.trazas ? { ...f, trazas: { ...f.trazas, segmentos: f.trazas.segmentos.filter(s => s.familia !== i).map(s => (s.familia > i ? { ...s, familia: s.familia - 1 } : s)) } } : f),
  }));
  const medidor = midiendo != null && (
    <Medidor modo="pl" titulo={`${textoFamilia(r.familias, midiendo).split(':')[0]}: apoye el celular en la estructura`} decl={listas.declinacion ?? -7} conv={listas.convergencia ?? 0}
      onCancelar={() => setMidiendo(null)}
      onListo={l => {
        const i = midiendo;
        const fams = r.familias.map((x, j) => j === i ? { ...x, dip: Math.round(l.dip!), dipdir: Math.round(l.dd!) % 360 } : x);
        set('familias', fams);
        const sig = fams.findIndex((f, j) => j > i && (f.dip == null || f.dipdir == null));
        setMidiendo(enCadena && sig >= 0 ? sig : null); // en cadena, la app pide medir la siguiente, en orden
      }} />
  );
  const tablaRmr = (<>
          {toggleZonas}
          <div className={`tabla-pts una${mismoEnZonas ? '' : ' zonas3'}`}>
            {!mismoEnZonas && <div className="tp-cab" style={{ gridTemplateColumns: cols }}>{ZONAS.map(z => <b key={z}>{NOMBRE_ZONA[z]}</b>)}</div>}
            {PARAMETROS.map(par => (
              <div key={par.id} className="tp-fila" style={{ gridTemplateColumns: cols }}>
                <span className="tp-nom">{par.nombre}{par.id === 'rqd' && c.puntajeRqdSugerido != null && <em className="sugerido">Sugerido: {c.puntajeRqdSugerido}</em>}</span>
                {(mismoEnZonas ? (['CORONA'] as Zona[]) : ZONAS).map(z => (
                  <SelectorRmr key={z} par={par} clase={sug(`rmr.${par.id}`)} pts={r.rmr[z][par.id]} dato={r.rmrDato?.[z]?.[par.id]}
                    on={v => ponerRmr(z, par.id, v)} onDato={(d, pts) => ponerDato(z, par.id, d, pts)} />
                ))}
              </div>
            ))}
            <div className="tp-fila" style={{ gridTemplateColumns: cols }}>
              <span className="tp-nom">Ajuste por orientación{c.ajusteIA && <em className="sugerido">Sugerido: {c.ajusteIA.ajuste}</em>}</span>
              {(mismoEnZonas ? (['CORONA'] as Zona[]) : ZONAS).map(z => (
                <select key={z} className={sug('ajuste')} value={r.ajuste[z] ?? ''} onChange={e => e.target.value !== '' && ponerAjuste(z, Number(e.target.value))}>
                  <option value="">—</option>
                  {AJUSTES_ORIENTACION.map(a => <option key={a.etiqueta} value={a.puntaje}>{a.puntaje} · {a.etiqueta}</option>)}
                </select>
              ))}
            </div>
          </div>
          {c.ajusteIA && <p className="tenue">Ajuste sugerido: {c.ajusteIA.calificacion} ({c.ajusteIA.ajuste}). {c.ajusteIA.explicacion}</p>}
          <TablaRmr c={c} />
  </>);
  const bloqueQ = (<>
          <section className="tarjeta">
            <h3>Cálculo de RQD · RQD = 115 − 3.3·Jv</h3>
            <div className="rejilla2">
              <Campo t="N° fracturas por m³ (Jv)"><NumIn className={sug('jv')} valor={r.jv} on={v => setR(p => ({ ...p, jv: v, manual: [...new Set([...(p.manual ?? []), 'jv'])], sugeridos: quitar(p, 'jv') }))} /></Campo>
              <Campo t="RQD (%)">
                <select value={r.rqdManual != null ? 'otro' : 'jv'} onChange={e => set('rqdManual', e.target.value === 'otro' ? (c.rqd ?? 10) : null)}>
                  <option value="jv">{r.jv != null ? `Calculado con Jv: ${rqdDesdeJv(r.jv)} %` : 'Calculado con Jv'}</option>
                  <option value="otro">✏️ Otro valor (escribir)</option>
                </select>
              </Campo>
            </div>
            {(r.manual ?? []).includes('jv') && <div className="jv-propio">
              <span>{r.jv == null ? 'Jv borrado: escriba su valor.' : 'Jv escrito por usted: se usa solo en este mapeo.'}{jvFam != null && r.jv !== jvFam ? ` Con los espaciados de las familias sale ${jvFam}.` : ''}</span>
              {jvFam != null && <button type="button" className="btn mini" onClick={() => setR(p => ({ ...p, jv: jvFam, manual: (p.manual ?? []).filter(x => x !== 'jv'), sugeridos: [...new Set([...(p.sugeridos ?? []), 'jv'])] }))}>↺ Usar {jvFam}</button>}
            </div>}
            {r.rqdManual != null && <div className="otro-valor"><span>RQD de campo (%)</span><NumIn valor={r.rqdManual} on={v => set('rqdManual', v == null ? null : Math.max(0, Math.min(100, v)))} /></div>}
            <p className="tenue">RQD usado en el Q y en el formato: <b>{c.rqd ?? '—'} %</b>{r.rqdManual != null ? ' (escrito en campo)' : ''}.</p>
          </section>
          {toggleZonas}
          {([['jn', 'Número de discontinuidades (Jn)', JN], ['jr', 'Número de rugosidad (Jr)', JR], ['ja', 'Número de alteración (Ja)', JA], ['jw', 'Agua subterránea (Jw)', JW]] as const).map(([k, t, ops]) => (
            <SelectorQ key={k} titulo={t} opciones={ops} r={r} mismo={mismoEnZonas} k={k} on={ponerQ} />
          ))}
          <SelectorQ titulo="Factor de reducción de esfuerzos (SRF)" opciones={SRF.flatMap(g => g.opciones.map(o => ({ ...o, texto: `${g.grupo}: ${o.texto}` })))} r={r} mismo={mismoEnZonas} k="srf" on={ponerQ} />
          <section className="tarjeta">
            <h3>Q = (RQD/Jn)·(Jr/Ja)·(Jw/SRF)</h3>
            <div className="tres">{ZONAS.map(z => <div key={z}><small>{NOMBRE_ZONA[z]}</small><b>{c.zonas[z].q ?? '—'}</b><small>{c.zonas[z].q != null ? claseQ(c.zonas[z].q!) : ''}</small></div>)}</div>
            {ZONAS.map(z => c.zonas[z].control?.alerta && <p key={z} className="alerta">{NOMBRE_ZONA[z]}: {c.zonas[z].control!.alerta}</p>)}
          </section>
  </>);
  const tarjetaEstructuras = (
          <section className="tarjeta">
            <h3>Estructuras (máx. 5)</h3>
            <p className="tenue">SD sistema de diaclasas · F falla · V veta · C contacto. Espaciado = distancia entre diaclasas de la misma familia; persistencia = largo de la traza. Con eso se calcula Jv y el tamaño real de las cuñas.</p>
            {r.familias.map((f, i) => {
              const pon = (k: keyof Familia, v: unknown) => {
                // fuera de rango no se guarda (un dip de 120° daría cuñas y red estereográfica sin sentido): se avisa en la fila
                const mal = typeof v !== 'number' ? null : k === 'dip' && (v < 0 || v > 90) ? 'El dip va de 0 a 90°.' : k === 'dipdir' && (v < 0 || v > 360) ? 'El dip direction va de 0 a 360°.'
                  : (k === 'espaciamiento' || k === 'persistencia' || k === 'potencia') && v < 0 ? 'No puede ser negativo.' : null;
                setErrFam(e => ({ ...e, [i]: mal }));
                if (mal) return;
                set('familias', r.familias.map((x, j) => j === i ? { ...x, [k]: k === 'dipdir' && v === 360 ? 0 : v } : x));
              };
              return (
              <div key={i} className="estr-fila">
                <div className="fila">
                  <span className="n">{i + 1}</span>
                  <select value={f.abrev} onChange={e => pon('abrev', e.target.value)}>{ABREVS.map(a => <option key={a}>{a}</option>)}</select>
                  <label className="mini-campo"><small>Dip</small><NumIn placeholder="°" valor={f.dip} on={v => pon('dip', v)} /></label>
                  <label className="mini-campo"><small>Dip dir.</small><NumIn placeholder="°" valor={f.dipdir} on={v => pon('dipdir', v)} /></label>
                </div>
                <div className="fila">
                  <span className="n" />
                  {f.abrev === 'F' || f.abrev === 'V'
                    ? <label className="mini-campo"><small>Potencia (m)</small><NumIn placeholder="0.05" valor={f.potencia} on={v => pon('potencia', v)} /></label>
                    : <label className="mini-campo"><small>Espaciado (m)</small><NumIn placeholder="0.30" valor={f.espaciamiento} on={v => pon('espaciamiento', v)} /></label>}
                  <label className="mini-campo"><small>Persist. (m)</small><NumIn placeholder="3" valor={f.persistencia} on={v => pon('persistencia', v)} /></label>
                  <button className="btn mini btn-med" aria-label={`Medir estructura ${i + 1} con la brújula`} onClick={() => { setEnCadena(false); setMidiendo(i); }}>🧭</button>
                  <button className="btn mini" aria-label={`Quitar estructura ${i + 1}`} onClick={() => { setErrFam({}); quitarFamilia(i); }}>×</button>
                </div>
                {errFam[i] && <p className="alerta">{errFam[i]} No se guardó ese valor.</p>}
              </div>);
            })}
            {jvFam != null && <p className="tenue">Con los espaciados: Jv = Σ 1/s = <b>{jvFam}</b> fract./m³ → RQD {rqdDesdeJv(jvFam)} %.</p>}
            {r.familias.length < 5 && <button className="btn mini" onClick={() => set('familias', [...r.familias, { abrev: 'SD', dip: null, dipdir: null }])}>+ Familia</button>}
            {r.familias.some(f => f.dip == null || f.dipdir == null) && <button className="btn primario" onClick={() => { setEnCadena(true); setMidiendo(r.familias.findIndex(f => f.dip == null || f.dipdir == null)); }}>🧭 Medir familias pendientes, en orden</button>}
            <details className="ayuda"><summary>¿Cómo medir Dip y Dip Direction?</summary>
              <ol>
                <li>Limpie la cara de la discontinuidad y apoye el <b>dorso</b> del celular bien plano sobre ella.</li>
                <li>Espere que el indicador de estabilidad diga "ESTABLE" y toque Registrar; no mueva el celular durante 3 s. No hace falta nivelarlo: va inclinado como la cara.</li>
                <li>Dip = inclinación del plano (0–90°). Dip direction = hacia dónde baja el plano (0–360°), no el rumbo.</li>
                <li>Aléjese al menos 1 m de pernos, malla, rieles y equipos; si sale "Interferencia magnética", repita en otro punto de la misma cara.</li>
                <li>Si no alcanza la cara, mida una paralela accesible de la misma familia.</li>
              </ol>
            </details>
          </section>
  );
  const tarjetaVistas = (<>
          {r.familias.some(f => f.dip != null && f.dipdir != null) && (() => {
            const rz = { HI: c.zonas.HI.total, CORONA: c.zonas.CORONA.total, HD: c.zonas.HD.total };
            const an = analizarCunas(r), va = vistaCunas(r, rz, 'antes', 0.72, false, 280), vd = vistaEstereo(r, 0.62, 280, listas);
            const se = va ? null : r.ancho && r.alto ? vistaSeccion(r, rz) : null, rs = an ? resumenCunas(an) : null;
            return <section className="tarjeta vistas">
              <h3>Vista planta y vista sección</h3>
              <p className="tenue">Calculadas con el dip / dip direction de cada estructura, el azimut, la sección y la excavación real. Así salen en el PDF.</p>
              <PlantaEditable r={r} rz={rz} onMover={cs => setR(p => ({ ...p, familias: p.familias.map((f, i) => { const x = cs.find(c => c.n === i + 1); return x ? { ...f, pos: x.pos } : f; }) }))} />
              <h3>Vista 3D: cuñas a lo largo del avance</h3>
              <Visor3D r={r} rz={rz} />
              {va && vd ? <>
                <h3>Sección antes del desatado y red estereográfica</h3>
                <div className="rejilla2 secciones">
                  <div dangerouslySetInnerHTML={{ __html: aSvg(va, 300, 417) }} />
                  <div dangerouslySetInnerHTML={{ __html: aSvg(vd, 300, 484) }} />
                </div>
                {rs && <div className="resumen-cunas">
                  <div className="rc antes"><small>Antes del desatado</small><b>{an!.bloques.length} cuñas</b><span>CAEN {rs.caen} · ALTO {rs.antes.ALTO - rs.caen} · MEDIO {rs.antes.MEDIO} · BAJO {rs.antes.BAJO}</span></div>
                  <div className={`rc ${rs.despues.ALTO ? 'mal' : rs.despues.MEDIO ? 'medio' : 'bien'}`}><small>Desatado y sostenido</small><b>{rs.quedan ? `Quedan ${rs.quedan} cuñas` : 'Sin cuñas sueltas'}</b><span>{rs.desatadas} desatadas · riesgo ALTO {rs.despues.ALTO} · MEDIO {rs.despues.MEDIO} · BAJO {rs.despues.BAJO}</span></div>
                </div>}
                {(va.notas.length > 0) && <ul className="tenue">{va.notas.map((n, i) => <li key={i}>{n}</li>)}</ul>}
                <p className="tenue">Análisis 2D en la sección del frente, con la red de diaclasas a su espaciamiento y solo dentro de la zona de influencia. El PDF trae una hoja con la tabla de cada cuña.</p>
              </> : se ? <div dangerouslySetInnerHTML={{ __html: aSvg(se) }} /> : <p className="tenue">Falta ancho, alto o 2 estructuras medidas para la sección.</p>}
            </section>;
          })()}
  </>);
  const medidorAz = midiendoAz && (
    <Medidor modo="az" titulo="Apunte el celular hacia el frente, en el eje de la labor" decl={listas.declinacion ?? -7} conv={listas.convergencia ?? 0}
      onCancelar={() => setMidiendoAz(false)}
      onListo={l => { if (l.az != null) set('azimut', Math.round(l.az) % 360); setMidiendoAz(false); }} />
  );
  // ===== Modo campo: 4 pasos =====
  const elegirTipo = (t: TipoRoca) => setR(p => {
    const q = { ...p, tipoGeologo: t };
    const pl = plantillaTipo(t, q, historial);
    return encajarTipo(completar(pl ? aplicarPlantilla(q, pl) : q), historial);
  });
  const plant = r.tipoGeologo ? plantillaTipo(r.tipoGeologo, r, historial) : null;
  const avisoTipo = r.tipoGeologo ? revisarTipo(r.tipoGeologo, r, historial) : null;
  const tipoCalc = c.tipoFinal;
  const choqueTipo = r.tipoGeologo && tipoCalc && tipoCalc !== r.tipoGeologo
    ? `Con los parámetros actuales el RMR es ${c.rmrFinal} → tipo ${tipoCalc}, no ${r.tipoGeologo}. Revise el parámetro que cambió o el tipo.` : null;
  const hayBase = historial.some(h => h.importado);
  useEffect(() => {
    if (modo !== 'campo' || paso !== 2) return;
    setR(p => encajarTipo(completar(p, { rehacer: true }), historial));
  }, [modo, paso]); // eslint-disable-line react-hooks/exhaustive-deps
  const tipoSel = TIPOS.find(t => t.tipo === (tipoCalc ?? r.tipoGeologo));
  const PASOS = ['Datos', 'Foto', 'Resultado', 'Formato'];
  const listoPaso = [!!(r.labor && r.azimut != null && r.tipoGeologo), listo.fotos && r.familias.some(f => f.dip != null), c.rmrFinal != null, listo.fir];
  const irPaso = (i: number) => { setPaso(i); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const ponerLabor = (v: string) => set('labor', v);
  const rampa = rampaDe(r);
  const cob = cobertura(r, listas.coberturas, listas.coberturaJusta !== false);
  const camara = esCamara(r);
  // PK de la rampa donde nace la cámara: los usados antes en esa misma cámara (el último primero)
  const pksRampa = [...new Set(historial.filter(h => h.pkRampa && h.labor && claveLabor(h.labor) === claveLabor(r.labor)).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '')).map(h => h.pkRampa!))];
  useEffect(() => { if (camara && !r.pkRampa && pksRampa[0]) setR(p => ({ ...p, pkRampa: pksRampa[0] })); }, [camara, r.labor]); // eslint-disable-line react-hooks/exhaustive-deps
  const campoRampa = <>
    <Campo t="Tipo de labor"><Segmentos valor={camara ? 'Cámara' : 'Rampa'} opciones={['Rampa', 'Cámara']} on={v => set('tipoLabor', v === 'Cámara' ? 'CAMARA' : 'RAMPA')} /></Campo>
    <Campo t={camara ? 'Rampa de la que nace' : 'Rampa'}><Segmentos valor={rampa} opciones={RAMPAS} on={v => set('rampa', v as Reporte['rampa'])} /></Campo>
    {camara && <Campo t="PK de la rampa (empalme de la cámara)">
      <input list="pks-rampa" inputMode="decimal" placeholder="0+943.6" value={r.pkRampa ?? ''} onChange={e => set('pkRampa', e.target.value)} />
      <datalist id="pks-rampa">{pksRampa.map(x => <option key={x} value={x} />)}</datalist></Campo>}
    {rampa && <p className="tenue">{cob ? <>Cobertura <b>{cob.m} m</b> {camara ? `en el PK ${cob.pk.toFixed(1)} de la rampa ${rampa}` : `en PK ${cob.pk.toFixed(1)}${pk(r.hasta) != null ? ' (promedio de Desde y Hasta)' : ' (PK inicial)'}`}.</>
      : camara ? 'La cobertura sale al escribir el PK de la rampa donde nace la cámara.'
      : pk(r.desde) == null ? 'La cobertura sale al escribir el PK Desde.' : `Falta la tabla de cobertura de la rampa ${rampa}: escríbala en ⚙️ Listas.`}</p>}
    {camara && <p className="tenue">En la cámara, Desde y Hasta son su propio PK: empieza en 0+00 y llega a su longitud (por ejemplo 0+32).</p>}
  </>;
  const secR = seccionDe(r);
  const ponerSeccion = (id: string) => setR(p => {
    const s = seccionPorId(id);
    return s ? { ...p, tipoSeccion: id, ancho: s.ancho, alto: s.alto } : { ...p, tipoSeccion: id };
  });
  const campoSeccion = <>
    <Campo t="Tipo de sección (Systra)">
      <select value={r.tipoSeccion || (secR.otra ? SECCION_OTRA : secR.sec.id)} onChange={e => ponerSeccion(e.target.value)}>
        {SECCIONES.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        <option value={SECCION_OTRA}>Otra sección (escribir ancho y alto)</option>
      </select></Campo>
    <p className="tenue">{secR.otra
      ? <>Sección fuera de la lista: el sostenimiento se propone con la sección tipo más parecida, <b>{secR.sec.nombre}</b>. Escriba el ancho y alto reales.</>
      : <>{secR.sec.uso}. Ancho y alto se llenan con la sección de diseño; corríjalos si la labor real es distinta (las cuñas usan esas medidas).</>}</p>
  </>;
  const campo = (
    <main className="contenido campo">
      {paso === 0 && <>
        <section className="tarjeta">
          <h3>Labor</h3>
          <Campo t="Labor"><Lista valor={r.labor} opciones={listas.labores} on={ponerLabor} /></Campo>
          {campoRampa}
          {campoSeccion}
          <Campo t="Sup. de geomecánica"><Lista valor={r.supervisor} opciones={listas.supervisores} on={v => setR(p => ({ ...p, supervisor: v, firmas: p.firmas.map((f, i) => (i === 0 && (!f.nombre || f.nombre === p.supervisor) ? { ...f, nombre: v } : f)) }))} /></Campo>
          <div className="rejilla2">
            <Campo t="Fecha"><input type="date" value={r.fecha} onChange={e => set('fecha', e.target.value)} /></Campo>
            <Campo t="Turno"><Segmentos valor={r.turno} opciones={['Día', 'Noche']} on={v => set('turno', v as Reporte['turno'])} /></Campo>
            <Campo t="Desde (PK)"><input inputMode="decimal" placeholder="0+924.7" value={r.desde} onChange={e => set('desde', e.target.value)} /></Campo>
            <Campo t="Avance (m)"><NumIn valor={r.avance} on={v => set('avance', v)} /></Campo>
            <Campo t="Hasta (PK)"><input className={sug('hasta')} inputMode="decimal" placeholder="Desde + avance" value={r.hasta} onChange={e => set('hasta', e.target.value)} /></Campo>
            <Campo t="Litología"><Lista valor={r.litologia.CORONA} opciones={listas.litologias} on={v => setR(p => ({ ...p, litologia: { HI: v, CORONA: v, HD: v } }))} /></Campo>
            <Campo t="Ancho (m)"><NumIn valor={r.ancho} on={v => set('ancho', v)} /></Campo>
            <Campo t="Alto (m)"><NumIn valor={r.alto} on={v => set('alto', v)} /></Campo>
          </div>
          <p className="tenue">Litología, RMR y Q valen para H.I., Corona y H.D.; si una zona es distinta, cámbiela en Resultado.</p>
        </section>
        <section className="tarjeta">
          <h3>Azimut del avance</h3>
          <div className="fila-az">
            <NumIn className="az-grande" placeholder="330" valor={r.azimut} on={v => { const mal = v != null && (v < 0 || v > 360); setErrAz(mal); if (!mal) set('azimut', v === 360 ? 0 : v); }} />
            <span className="az-u">° UTM</span>
            <button className="btn" onClick={() => setMidiendoAz(true)}>🧭 Medir</button>
          </div>
          {errAz && <p className="alerta">El azimut va de 0 a 360°. No se guardó ese valor.</p>}
          <p className="tenue">Si la foto es de otro celular o de WhatsApp, escríbalo aquí. Si la foto trae brújula, se llena solo.</p>
        </section>
        <section className="tarjeta">
          <h3>Tipo de roca <small className="tenue">según el geólogo a cargo</small></h3>
          <div className="tipos-roca">
            {TIPOS.map(t => <button key={t.tipo} className={r.tipoGeologo === t.tipo ? 'sel' : ''} style={{ background: t.color, color: t.texto }} onClick={() => elegirTipo(t.tipo)}>
              <b>{t.tipo}</b><small>{t.min}–{t.max}</small></button>)}
          </div>
          {r.tipoGeologo && (plant
            ? <p className="ok">Listo: se llenaron RMR y Q con el mapeo típico de {plant.fuente}. <b>RMR {c.rmrFinal ?? '—'} · Q {c.zonas.CORONA.q ?? '—'}</b>. Si algo cambia en el frente, ajústelo en Resultado.</p>
            : hayBase && <p className="alerta">En su base no hay mapeos tipo {r.tipoGeologo}{r.labor ? ` en ${r.labor}` : ''}. Llene los parámetros en Resultado.</p>)}
          {!hayBase && <div className="cargar-base">
            <p><b>Cargue sus mapeos una sola vez</b> y al elegir el tipo de roca se llena todo el RMR y el Q. Quedan solo en este celular.</p>
            <label className="btn primario">📦 Cargar datos de Justa<input type="file" hidden onChange={async e => {
              const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
              setMsgBase('Cargando…');
              try { setMsgBase((await import('../ia/paquete').then(m => m.cargarDatos(f)))); onBase?.(); } catch (err) { setMsgBase(`No se pudo: ${(err as Error).message}`); }
            }} /></label>
          </div>}
          {msgBase && <p className="tenue">{msgBase}</p>}
          {avisoTipo && <p className="alerta">🤖 {avisoTipo}</p>}
        </section>
      </>}
      {paso === 1 && <>
        <FotoIA simple r={r} setR={setR} historial={historial} decl={listas.declinacion ?? -7} conv={listas.convergencia ?? 0} onMedir={i => { setEnCadena(false); setMidiendo(i); }} />
        {tarjetaEstructuras}
      </>}
      {paso === 2 && <>
        <section className="tarjeta heroe" style={tipoSel ? { background: tipoSel.color, color: tipoSel.texto } : {}}>
          <div className="heroe-fila">
            <div><small>RMR de diseño</small><b>{c.rmrFinal ?? '—'}</b></div>
            <div><small>Tipo de roca</small><b>{tipoCalc ? `ST-${tipoCalc}` : '—'}</b></div>
            <div><small>Q (corona)</small><b>{c.zonas.CORONA.q ?? '—'}</b></div>
          </div>
          <small>RMR H.I. / Corona / H.D.: {ZONAS.map(z => c.zonas[z].total ?? '—').join(' / ')} · RQD {c.rqd ?? '—'}%</small>
        </section>
        {choqueTipo && <p className="alerta">{choqueTipo}</p>}
        {avisoTipo && <p className="alerta">🤖 {avisoTipo}</p>}
        {c.diseno?.alerta && <p className="alerta">{c.diseno.alerta}</p>}
        {riesgoIA && <section className="tarjeta">
          <h3>Nivel de riesgo</h3>
          <Segmentos valor={r.nivelRiesgo} opciones={listas.riesgos} on={v => setR(p => ({ ...p, nivelRiesgo: v, sugeridos: (p.sugeridos ?? []).filter(x => x !== 'nivelRiesgo') }))} />
          <p className="tenue">🤖 {riesgoIA.nivel.toUpperCase()} por: {riesgoIA.motivos.join('; ')}.</p>
        </section>}
        <details className="tarjeta ajuste"><summary>Ajustar parámetros RMR</summary>{tablaRmr}</details>
        <details className="tarjeta ajuste"><summary>Ajustar Jv y Q</summary>{bloqueQ}</details>
        <section className="tarjeta">
          <h3>Sostenimiento {(r.sugeridos ?? []).includes('sostenimiento') && <span className="sugerido">Según Systra</span>}</h3>
          {r.sostenimiento.map((l, i) => (
            <div key={i} className="fila"><LineaLarga valor={l} on={v => set('sostenimiento', r.sostenimiento.map((x, j) => j === i ? v : x))} />
              <button className="btn mini" onClick={() => set('sostenimiento', r.sostenimiento.filter((_, j) => j !== i))}>×</button></div>
          ))}
          <button className="btn mini" onClick={() => set('sostenimiento', [...r.sostenimiento, ''])}>+ Línea</button>
          <TablaSost r={r} setR={setR} />
        </section>
        <section className="tarjeta">
          <h3>Condición geomecánica</h3>
          <textarea className={sug('condicion')} rows={5} value={r.condicion} onChange={e => set('condicion', e.target.value)} />
        </section>
        {tarjetaVistas}
      </>}
      {paso === 3 && <>
        <section className="tarjeta">
          <h3>Verificación de sostenimiento anterior</h3>
          <p className="tenue">Toque una opción por fila; en el formato sale encerrada en un círculo. Toque de nuevo para quitarla.</p>
          {ITEMS_VERIF.map(it => (
            <div key={it} className="fila-verif"><span className="etq">{it}</span>
              <Segmentos valor={r.verificacion[it]} opciones={['CUMPLE', 'NO CUMPLE', 'NO APLICA']}
                on={v => set('verificacion', { ...r.verificacion, [it]: v as Verif })} /></div>
          ))}
          <Campo t="Observaciones"><textarea rows={3} placeholder="Escriba sus observaciones (salen en el recuadro OBSERVACIONES del formato)" value={r.observaciones} onChange={e => set('observaciones', e.target.value)} /></Campo>
        </section>
        <section className="tarjeta">
          <h3>Firmas</h3>
          {r.firmas.map((f, i) => (
            <div key={f.rol} className="bloque"><small>{f.rol}</small>
              <input placeholder="Nombre" value={f.nombre} onChange={e => set('firmas', r.firmas.map((x, j) => j === i ? { ...x, nombre: e.target.value, fecha: x.fecha || r.fecha } : x))} /></div>
          ))}
        </section>
        <Resumen r={r} c={c} listas={listas} onEnviar={onEnviar} />
        <button className="btn" onClick={() => { setModo('detalle'); window.scrollTo({ top: 0 }); }}>Ver y editar todo el formato</button>
      </>}
    </main>
  );
  return (<>
    {medidor}{medidorAz}
    <div className="pantalla" style={midiendo != null || midiendoAz ? { display: 'none' } : undefined}>
      <header className="barra">
        <button className="btn-atras" onClick={onSalir} aria-label="Volver a reportes">‹</button>
        <img className="barra-logo" src="./logo-lk.png" alt="" />
        <div className="barra-tit"><h1>{r.labor || 'Nuevo reporte'}</h1><span className="sub">{[r.desde && `PK ${r.desde}`, r.fecha && r.fecha.split('-').reverse().join('/').replace(/\/20(\d\d)$/, '/$1'), estado].filter(Boolean).join(' · ')}</span></div>
      </header>
      {modo === 'campo'
        ? <nav className="pasos-campo">{PASOS.map((t, i) => <button key={t} className={`${paso === i ? 'activo' : ''}${listoPaso[i] ? ' hecho' : ''}`} onClick={() => irPaso(i)}><i>{listoPaso[i] ? '✓' : i + 1}</i>{t}</button>)}</nav>
        : <div className="progreso"><div style={{ width: `${(hechos / totalPasos) * 100}%` }} /><span>{hechos} de {totalPasos} listos</span></div>}
      {modo === 'campo' ? campo : <main className="contenido">

        <Seccion titulo="Datos de la labor" listo={listo.cab} resumen={[r.labor, r.desde, r.avance != null ? `${r.avance} m` : ""].filter(Boolean).join(" · ") || 'Se llena una sola vez'} abierta={abierta} setAbierta={setAbierta} id="cab">
          <p className="nota">Se llenan una sola vez y valen para todo el reporte: Frente, H.I., Corona y H.D.</p>
          <Campo t="N° correlativo (sale en el formato)"><input inputMode="numeric" value={r.correlativo} onChange={e => set('correlativo', e.target.value)} /></Campo>
          <Campo t="Labor"><Lista valor={r.labor} opciones={listas.labores} on={ponerLabor} /></Campo>
          {campoRampa}
          {campoSeccion}
          <Campo t="Sup. de geomecánica"><Lista valor={r.supervisor} opciones={listas.supervisores} on={v => set('supervisor', v)} /></Campo>
          <div className="rejilla2">
            <Campo t="Fecha"><input type="date" value={r.fecha} onChange={e => set('fecha', e.target.value)} /></Campo>
            <Campo t="Turno"><Segmentos valor={r.turno} opciones={['Día', 'Noche']} on={v => set('turno', v as Reporte['turno'])} /></Campo>
            <Campo t="Desde (PK)"><input inputMode="decimal" placeholder="0+924.7" value={r.desde} onChange={e => set('desde', e.target.value)} /></Campo>
            <Campo t="Hasta (PK)"><input inputMode="decimal" placeholder="0+928.7" value={r.hasta} onChange={e => set('hasta', e.target.value)} /></Campo>
            <Campo t="Avance (m), de topografía"><NumIn valor={r.avance} on={v => set('avance', v)} /></Campo>
            <Campo t="Azimut (°) UTM"><NumIn valor={r.azimut} on={v => set('azimut', v)} /></Campo>
            <Campo t="Ancho (m)"><NumIn valor={r.ancho} on={v => set('ancho', v)} /></Campo>
            <Campo t="Alto (m)"><NumIn valor={r.alto} on={v => set('alto', v)} /></Campo>
          </div>
          <Campo t="Nivel de riesgo"><Segmentos valor={r.nivelRiesgo} opciones={listas.riesgos} on={v => setR(p => ({ ...p, nivelRiesgo: v, sugeridos: (p.sugeridos ?? []).filter(x => x !== 'nivelRiesgo') }))} /></Campo>
          {riesgoIA && <div className={`propuesta-riesgo ${r.nivelRiesgo && r.nivelRiesgo !== riesgoIA.opcion ? 'difiere' : ''}`}>
            <p><span className="sugerido">Sugerido por IA</span> Riesgo <b>{riesgoIA.nivel.toUpperCase()}</b> por: {riesgoIA.motivos.join('; ')}.</p>
            {r.nivelRiesgo && r.nivelRiesgo !== riesgoIA.opcion && <p className="tenue">Usted marcó {r.nivelRiesgo}. Revise si hay algo que la app no ve (condición del frente, desatado, sismicidad).</p>}
            {riesgoIA.opcion && r.nivelRiesgo !== riesgoIA.opcion && <button className="btn mini" onClick={() => setR(p => ({ ...p, nivelRiesgo: riesgoIA.opcion!, sugeridos: [...new Set([...(p.sugeridos ?? []), 'nivelRiesgo'])] }))}>Usar {riesgoIA.opcion}</button>}
          </div>}
        </Seccion>

        <section className="seccion abierta" id="sec-fotos">
          <div className="sec-cab estatica"><span className={`sec-ico${listo.fotos ? ' listo' : ''}`}>{listo.fotos ? '✓' : '📷'}</span>
            <span className="sec-tit">Fotos y estructuras<small className="sec-res">La IA revisa la foto, avisa si no es labor y propone</small></span></div>
          <div className="sec-cuerpo">
            <FotoIA r={r} setR={setR} historial={historial} decl={listas.declinacion ?? -7} conv={listas.convergencia ?? 0} onMedir={i => { setEnCadena(false); setMidiendo(i); }} />
          </div>
        </section>

        <Seccion titulo="RMR (puntos)" resumen={resumenRmr(c)} abierta={abierta} setAbierta={setAbierta} id="rmr" listo={listo.rmr}>
          {tablaRmr}
        </Seccion>

        <Seccion titulo="RQD y Q de Barton" resumen={resumenQ(c)} abierta={abierta} setAbierta={setAbierta} id="q" listo={listo.q}>
          {bloqueQ}
        </Seccion>

        <Seccion titulo="Litología y estructuras" resumen={`${r.familias.filter(f => f.dip != null).length} familias`} abierta={abierta} setAbierta={setAbierta} id="est" listo={listo.est}>
          <section className="tarjeta">
            <h3>Litología</h3>
            {ZONAS.map(z => <Campo key={z} t={NOMBRE_ZONA[z]}><Lista valor={r.litologia[z]} opciones={listas.litologias}
              on={v => setR(p => ({ ...p, litologia: mismoEnZonas ? { HI: v, CORONA: v, HD: v } : { ...p.litologia, [z]: v } }))} /></Campo>)}
          </section>
          {tarjetaEstructuras}
          <section className="tarjeta">
            <h3>Excavación real</h3>
            <p className="tenue">Diferencia entre el contorno real y el de diseño, medida en el frente (m): positivo = sobreexcavación, negativo = subexcavación. Se dibuja en la sección y entra en el análisis de cuñas.</p>
            <div className="rejilla3">
              {ZONAS.map(z => <label key={z} className="campo"><span>{NOMBRE_ZONA[z]}</span>
                <NumConSigno valor={r.sobreexc?.[z] ?? null} on={v => set('sobreexc', { ...(r.sobreexc ?? {}), [z]: v })} /></label>)}
            </div>
            {r.familias.some(f => f.abrev === 'F' || f.abrev === 'V') && <div className="rejilla3">
              {r.familias.map((f, i) => (f.abrev === 'F' || f.abrev === 'V') && <label key={i} className="campo"><span>Potencia {f.abrev}{i + 1} (m)</span>
                <NumIn placeholder="0.05" valor={f.potencia} on={v => set('familias', r.familias.map((x, j) => j === i ? { ...x, potencia: v } : x))} /></label>)}
            </div>}
          </section>
          {tarjetaVistas}
        </Seccion>

        <Seccion titulo="Condición y verificación" resumen={r.condicion ? "lleno" : ""} abierta={abierta} setAbierta={setAbierta} id="cond" listo={listo.cond}>
          <button className="btn" onClick={() => setR(p => ({ ...p, condicion: redactarCondicion(p, calcular(p)), sugeridos: [...new Set([...(p.sugeridos ?? []), 'condicion'])] }))}>✍️ Redactar con IA</button>
          <Campo t="Condición geomecánica"><textarea className={sug('condicion')} rows={5} value={r.condicion} onChange={e => set('condicion', e.target.value)} /></Campo>
          <section className="tarjeta">
            <h3>Verificación de sostenimiento anterior</h3>
            {ITEMS_VERIF.map(it => (
              <div key={it} className="fila"><span className="etq">{it}</span>
                <Segmentos valor={r.verificacion[it]} opciones={['CUMPLE', 'NO CUMPLE', 'NO APLICA']}
                  on={v => set('verificacion', { ...r.verificacion, [it]: v as Verif })} /></div>
            ))}
          </section>
          <Campo t="Observaciones"><textarea rows={3} value={r.observaciones} onChange={e => set('observaciones', e.target.value)} /></Campo>
        </Seccion>

        <Seccion titulo="Sostenimiento" resumen={c.tipoFinal ? `ST-${c.tipoFinal}` : ""} abierta={abierta} setAbierta={setAbierta} id="sos" listo={listo.sos}>
          <TablaRmr c={c} />
          {c.diseno?.alerta && <p className="alerta">{c.diseno.alerta}</p>}
          <Campo t="RMR de diseño (vacío = el calculado)">
            <input inputMode="decimal" placeholder={String(c.diseno?.rmr ?? '')} value={r.rmrDisenoManual ?? ''} onChange={e => set('rmrDisenoManual', num(e.target.value))} /></Campo>
          {c.propuesta && <section className="tarjeta">
            <h3>Propuesta según Systra (sección {c.propuesta.seccion.nombre.split(' · ')[0]}) <span className="sugerido">Sugerido por la app</span></h3>
            {c.propuesta.alertas.map(a => <p key={a} className="alerta">{a}</p>)}
            {c.propuesta.seccion.nota && <p className="tenue">{c.propuesta.seccion.nota}</p>}
            {c.propuesta.avanceMax != null && r.avance != null && r.avance > c.propuesta.avanceMax && <p className="alerta">El avance ({r.avance} m) pasa el máximo de Systra para esta sección y roca ({c.propuesta.avanceMax} m).</p>}
            <ul>{c.propuesta.lineas.map(l => <li key={l}>{l}</li>)}</ul>
            {c.propuesta.filas != null && <p className="tenue">Con {r.avance} m de avance salen {c.propuesta.filas} filas.</p>}
            <label className="interruptor"><input type="checkbox" checked={r.ordenFilas === 'mayorPrimero'} onChange={e => set('ordenFilas', e.target.checked ? 'mayorPrimero' : 'menorPrimero')} /> Escribir filas mayor primero (11x10)</label>
            <button className="btn primario" onClick={() => set('sostenimiento', [...c.propuesta!.lineas])}>Usar esta propuesta</button>
          </section>}
          <section className="tarjeta">
            <h3>Indicaciones de sostenimiento (lo que va al formato)</h3>
            {r.sostenimiento.map((l, i) => (
              <div key={i} className="fila"><LineaLarga valor={l} on={v => set('sostenimiento', r.sostenimiento.map((x, j) => j === i ? v : x))} />
                <button className="btn mini" onClick={() => set('sostenimiento', r.sostenimiento.filter((_, j) => j !== i))}>×</button></div>
            ))}
            <button className="btn mini" onClick={() => set('sostenimiento', [...r.sostenimiento, ''])}>+ Línea</button>
            <TablaSost r={r} setR={setR} />
          </section>
        </Seccion>

        <Seccion titulo="Indicaciones y firmas" resumen={r.firmas.filter(f => f.nombre).length ? `${r.firmas.filter(f => f.nombre).length} firmas` : ""} abierta={abierta} setAbierta={setAbierta} id="fir" listo={listo.fir}>
          <section className="tarjeta">
            <h3>Indicaciones adicionales</h3>
            {r.adicionales.map((a, i) => (
              <div key={i} className="bloque">
                <div className="rejilla2">
                  <input type="date" value={a.fecha} onChange={e => set('adicionales', r.adicionales.map((x, j) => j === i ? { ...x, fecha: e.target.value } : x))} />
                  <input type="time" value={a.hora} onChange={e => set('adicionales', r.adicionales.map((x, j) => j === i ? { ...x, hora: e.target.value } : x))} />
                </div>
                <input placeholder="Nombre y apellidos" value={a.nombre} onChange={e => set('adicionales', r.adicionales.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x))} />
                <textarea rows={2} placeholder="Indicación" value={a.indicacion} onChange={e => set('adicionales', r.adicionales.map((x, j) => j === i ? { ...x, indicacion: e.target.value } : x))} />
                <button className="btn mini" onClick={() => set('adicionales', r.adicionales.filter((_, j) => j !== i))}>Quitar</button>
              </div>
            ))}
            {r.adicionales.length < 2 && <button className="btn mini" onClick={() => set('adicionales', [...r.adicionales, { fecha: r.fecha, hora: '', nombre: '', indicacion: '' }])}>+ Indicación</button>}
          </section>
          <section className="tarjeta">
            <h3>Firmas</h3>
            {r.firmas.map((f, i) => (
              <div key={f.rol} className="bloque"><small>{f.rol}</small>
                <div className="rejilla2">
                  <input placeholder="Nombre" value={f.nombre} onChange={e => set('firmas', r.firmas.map((x, j) => j === i ? { ...x, nombre: e.target.value } : x))} />
                  <input type="date" value={f.fecha} onChange={e => set('firmas', r.firmas.map((x, j) => j === i ? { ...x, fecha: e.target.value } : x))} />
                </div></div>
            ))}
            <p className="tenue">La firma dibujada con el dedo se agrega con la exportación a PDF.</p>
          </section>
        </Seccion>

        <Seccion titulo="Consejos de la IA" resumen={avisos.length ? `${avisos.length} aviso(s)` : 'sin avisos'} abierta={abierta} setAbierta={setAbierta} id="ia">
          {avisos.length ? <ul className="consejos">{avisos.map(a => <li key={a}>{a}</li>)}</ul> : <p className="ok">Nada que observar por ahora.</p>}
        </Seccion>
        <Seccion titulo="Revisar y descargar" resumen="PDF · Excel" abierta={abierta} setAbierta={setAbierta} id="res"><Resumen r={r} c={c} listas={listas} onEnviar={onEnviar} /></Seccion>
        {!r.importado && <button className="btn" onClick={() => { setModo('campo'); window.scrollTo({ top: 0 }); }}>Volver al modo campo (4 pasos)</button>}
      </main>}
      {modo === 'campo' ? <nav className="pie-campo">
        <button className="btn" disabled={paso === 0} onClick={() => irPaso(paso - 1)}>‹ Atrás</button>
        {paso < 3 ? <button className="btn primario" onClick={() => irPaso(paso + 1)}>{['Siguiente: foto', 'Ver resultado', 'Ir al formato'][paso]} ›</button>
          : <button className="btn primario" onClick={onSalir}>Terminar</button>}
      </nav> : <nav className="barra-abajo">
        <button onClick={() => document.getElementById('sec-fotos')?.scrollIntoView({ behavior: 'smooth' })}><span>📷</span>Fotos</button>
        <button onClick={() => ir('rmr')}><span>🪨</span>RMR</button>
        <button onClick={() => ir('est')}><span>🧭</span>Medir</button>
        <button className="principal" onClick={() => ir('res')}><span>⬇</span>Descargar</button>
      </nav>}
    </div>
  </>
  );
}

function Campo({ t, children }: { t: string; children: React.ReactNode }) {
  return <label className="campo"><span>{t}</span>{children}</label>;
}
/** Número que puede ser negativo: guarda el texto mientras se escribe ("-", "-0.") y entrega el número válido. */
function NumConSigno({ valor, on }: { valor: number | null; on: (v: number | null) => void }) {
  const [t, setT] = useState(valor == null ? '' : String(valor));
  useEffect(() => { if (valor == null ? t !== '' && !/^[-+]?[.,]?$/.test(t) : Number(t.replace(',', '.')) !== valor) setT(valor == null ? '' : String(valor)); }, [valor]); // eslint-disable-line react-hooks/exhaustive-deps
  return <input inputMode="text" placeholder="0.00" value={t} onChange={e => { const s = e.target.value; setT(s); const n = Number(s.replace(',', '.')); on(s.trim() === '' || !Number.isFinite(n) ? null : n); }} />;
}
function Lista({ valor, opciones, on }: { valor: string; opciones: string[]; on: (v: string) => void }) {
  const id = useMemo(() => 'l' + Math.random().toString(36).slice(2), []);
  return <><input list={id} value={valor} onChange={e => on(e.target.value)} /><datalist id={id}>{opciones.map(o => <option key={o} value={o} />)}</datalist></>;
}
function Segmentos({ valor, opciones, on }: { valor: string; opciones: string[]; on: (v: string) => void }) {
  return <div className="segmentos">{opciones.map(o => <button key={o} type="button" className={valor === o ? 'sel' : ''} onClick={() => on(valor === o ? '' : o)}>{o}</button>)}</div>;
}
/** Desplegable de un parámetro del RMR con la opción de escribir el dato: el valor medido (si el parámetro es numérico)
 *  y el puntaje, que sale solo de la tabla del formato y se puede corregir a un valor intermedio. */
function SelectorRmr({ par, clase, pts, dato, on, onDato }: { par: Parametro; clase: string; pts: number | undefined; dato: number | undefined; on: (v: number) => void; onDato: (d: number | null, pts?: number) => void }) {
  const [otro, setOtro] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const esOtro = otro || dato != null || (pts != null && !par.clases.some(c => c.puntaje === pts));
  const dm = DATO_MEDIDO[par.id], max = puntajeMax(par.id);
  return (
    <div className="tp-celda">
      <select className={clase} value={esOtro ? 'otro' : pts ?? ''} onChange={e => {
        const v = e.target.value; setErr(null);
        if (v === 'otro') { setOtro(true); return; }
        setOtro(false); if (dato != null) onDato(null); if (v !== '') on(Number(v));
      }}>
        <option value="">—</option>
        {par.clases.map(cl => <option key={cl.etiqueta} value={cl.puntaje}>{cl.puntaje} · {cl.etiqueta}</option>)}
        <option value="otro">✏️ Escribir mi dato</option>
      </select>
      {esOtro && <div className="tp-otro">
        {dm && <label><small>Dato medido ({dm.unidad})</small><NumIn placeholder={dm.unidad} valor={dato} on={v => {
          if (v == null) { onDato(null); setErr(null); return; }
          if (v < dm.min || v > dm.max) { setErr(`El dato va de ${dm.min} a ${dm.max} ${dm.unidad}; no se guardó.`); return; }
          setErr(null); onDato(v, puntajeDeDato(par.id, v) ?? undefined);
        }} /></label>}
        <label><small>Puntaje (0 a {max})</small><NumIn placeholder="pts" valor={pts} on={v => {
          if (v == null) return;
          if (v < 0 || v > max) { setErr(`El puntaje va de 0 a ${max}; no se guardó.`); return; }
          setErr(null); on(v);
        }} /></label>
        {err && <em className="tp-err">{err}</em>}
      </div>}
    </div>
  );
}
/** Línea de texto que crece sola: si el texto no entra en un renglón baja al siguiente dentro del mismo recuadro
 *  (no se corta ni se esconde). Enter no agrega saltos: cada indicación es una línea del formato. */
/** Tabla de sostenimiento del formato: sale marcada según el tipo de roca y las indicaciones; el ingeniero puede cambiar cada marca. */
function TablaSost({ r, setR }: { r: Reporte; setR: (f: (p: Reporte) => Reporte) => void }) {
  const auto = marcasAuto(r).claves, mias = r.marcasSost, claves = mias ?? auto;
  const alternar = (k: string) => setR(p => { const base = p.marcasSost ?? marcasAuto(p).claves; return { ...p, marcasSost: base.includes(k) ? base.filter(x => x !== k) : [...base, k] }; });
  const zonas = r.zonasPerno ?? [];
  const zona = (z: Zona) => setR(p => { const a = p.zonasPerno ?? []; const n = a.includes(z) ? a.filter(x => x !== z) : [...a, z]; return { ...p, zonasPerno: n.length ? n : undefined }; });
  const txtZona = textoZonasPerno(r.zonasPerno);
  return <div className="tabla-sost">
    <h4>Tabla de sostenimiento del formato <span className="sugerido">{mias ? 'Marcado por usted' : 'Según tipo de roca'}</span></h4>
    <p className="tenue">Toque para marcar o quitar. Puede marcar más de una (por ejemplo, en intersecciones).</p>
    {OPCIONES_SOST.map(g => <div key={g.grupo} className="ts-grupo"><span className="ts-nombre">{g.grupo}</span>
      <div className="ts-ops">{g.opciones.map(o => <button key={o.clave} type="button" aria-pressed={claves.includes(o.clave)} className={claves.includes(o.clave) ? 'sel' : ''} onClick={() => alternar(o.clave)}>{o.corto}</button>)}</div></div>)}
    {mias && <button className="btn mini" onClick={() => setR(p => ({ ...p, marcasSost: undefined }))}>↺ Volver a lo del tipo de roca</button>}
    <div className="ts-grupo"><span className="ts-nombre">Perno en</span>
      <div className="ts-ops">
        <button type="button" aria-pressed={!txtZona} className={!txtZona ? 'sel' : ''} onClick={() => setR(p => ({ ...p, zonasPerno: undefined }))}>Toda la sección</button>
        {([['CORONA', 'Corona'], ['HI', 'Hastial izq.'], ['HD', 'Hastial der.']] as [Zona, string][]).map(([z, n]) => <button key={z} type="button" aria-pressed={!!txtZona && zonas.includes(z)} className={txtZona && zonas.includes(z) ? 'sel' : ''} onClick={() => zona(z)}>{n}</button>)}
      </div></div>
    {txtZona && <p className="tenue">En las indicaciones del formato saldrá: “{txtZona}”.</p>}
  </div>;
}

function LineaLarga({ valor, on }: { valor: string; on: (v: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = ref.current; if (!t) return; t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }, [valor]);
  return <textarea ref={ref} className="linea-larga" rows={1} value={valor} onChange={e => on(e.target.value.replace(/\n/g, ' '))} />;
}
function SelectorQ({ titulo, opciones, r, mismo, k, on }: { titulo: string; opciones: readonly OpcionQ[]; r: Reporte; mismo: boolean; k: 'jn' | 'jr' | 'ja' | 'jw' | 'srf'; on: (z: Zona, k: 'jn' | 'jr' | 'ja' | 'jw' | 'srf', v: number) => void }) {
  // "Otro valor": si el valor no está en la tabla (o el usuario lo elige), se escribe a mano.
  const [otro, setOtro] = useState<Partial<Record<Zona, boolean>>>({});
  const esOtro = (z: Zona) => otro[z] || (r.q[z][k] != null && !opciones.some(o => o.valor === r.q[z][k]));
  return (
    <section className="tarjeta"><h3>{titulo}</h3>
      {(mismo ? (['CORONA'] as Zona[]) : ZONAS).map(z => (
        <div key={z} className="fila">
          {!mismo && <span className="etq">{NOMBRE_ZONA[z]}</span>}
          <select className={r.sugeridos?.includes(`q.${k}`) ? 'sug' : ''} value={esOtro(z) ? 'otro' : r.q[z][k] ?? ''}
            onChange={e => { if (e.target.value === 'otro') { setOtro(o => ({ ...o, [z]: true })); return; } setOtro(o => ({ ...o, [z]: false })); if (e.target.value !== '') on(z, k, Number(e.target.value)); }}>
            <option value="">—</option>
            {opciones.map((o, i) => <option key={i} value={o.valor}>{o.valor} · {o.texto}{o.rango ? ` (${o.rango[0]}–${o.rango[1]})` : ''}</option>)}
            <option value="otro">✏️ Otro valor (escribir)</option>
          </select>
          {esOtro(z) && <NumIn className="corto" placeholder="valor" valor={r.q[z][k]} on={v => v != null && on(z, k, v)} />}
        </div>
      ))}
    </section>
  );
}
function TablaRmr({ c }: { c: ReturnType<typeof calcular> }) {
  return (
    <section className="tarjeta">
      <div className="tres">{ZONAS.map(z => {
        const t = TIPOS.find(x => x.tipo === c.zonas[z].tipo);
        return <div key={z} style={t ? { background: t.color, color: t.texto } : {}}><small>{NOMBRE_ZONA[z]}</small>
          <b>{c.zonas[z].total ?? '—'}</b><small>básico {c.zonas[z].basico ?? '—'}{t ? ` · ST-${t.tipo}` : ''}</small></div>;
      })}</div>
    </section>
  );
}
function Resumen({ r, c, listas, onEnviar }: { r: Reporte; c: ReturnType<typeof calcular>; listas: Listas; onEnviar?: (r: Reporte) => void }) {
  const faltan: string[] = [];
  if (!r.labor) faltan.push('labor');
  if (r.avance == null) faltan.push('avance');
  if (r.azimut == null) faltan.push('azimut');
  ZONAS.forEach(z => c.zonas[z].total == null && faltan.push(`RMR ${NOMBRE_ZONA[z]}`));
  if (r.jv == null) faltan.push('Jv');
  ZONAS.forEach(z => c.zonas[z].q == null && faltan.push(`Q ${NOMBRE_ZONA[z]}`));
  if (!r.sostenimiento.length) faltan.push('indicaciones de sostenimiento');
  return (
    <>
      {faltan.length ? <p className="alerta">Falta: {faltan.join(', ')}.</p> : <p className="ok">Formato completo.</p>}
      <TablaRmr c={c} />
      <section className="tarjeta">
        <p><b>{r.labor}</b>{r.desde && ` · ${r.desde}${r.hasta ? ` a ${r.hasta}` : ''}`} · avance {r.avance ?? '—'} m · azimut {r.azimut ?? '—'}°</p>
        <p>RQD {c.rqd ?? '—'}% · Q {ZONAS.map(z => c.zonas[z].q ?? '—').join(' / ')}</p>
        <p>RMR de diseño {c.rmrFinal ?? '—'} → ST-{c.tipoFinal ?? '—'}</p>
        <ul>{r.sostenimiento.map(l => <li key={l}>{l}</li>)}</ul>
      </section>
      <Descargas r={r} listas={listas} onEnviar={onEnviar} />
    </>
  );
}

function Descargas({ r, listas, onEnviar }: { r: Reporte; listas: Listas; onEnviar?: (r: Reporte) => void }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [listo, setListo] = useState<{ datos: Uint8Array; nombre: string; mime: string; tipo: string } | null>(null);
  const [msgE, setMsgE] = useState<string | null>(null);
  const [listoVarios, setListoVarios] = useState<{ archivos: ArchivoEnvio[]; carpeta: string; resumen: string } | null>(null);
  // si el mapeo cambia (volvió a otra ventana y cambió algo), el archivo ya generado queda viejo: se descarta
  useEffect(() => { setListo(null); setMsg(null); }, [r]);
  const [color, setColor] = useState<Tinta>(tinta());
  type Img3d = Awaited<ReturnType<typeof import('../export/imagenes3d').imagenes3d>>;
  /** PDF o Excel del reporte modelo (formato + ficha VG en una hoja A4). */
  const generarModelo = async (tipo: 'xlsx' | 'pdf', img3d: Img3d): Promise<{ datos: Uint8Array; nombre: string }> => {
    let datos: Uint8Array;
    const mx = await import('../export/modeloXlsx');
    // logos de AESA y Marcobre desde la plantilla oficial que ya trae la app
    const logos = await fetch('./plantilla/formato.xlsx').then(x => x.ok ? x.arrayBuffer() : null).then(b => b ? mx.logosDePlantilla(new Uint8Array(b)) : {}).catch(() => ({}));
    if (tipo === 'pdf') datos = await (await import('../export/modeloPdf')).generarModeloPdf(r, listas, { ...logos, img3d });
    else {
      const im = await import('../export/imagenes');
      const v = await im.vistasPng(r, true, img3d?.apaisada ?? img3d?.caja, listas).catch(() => ({} as { planta?: Uint8Array; seccion?: Uint8Array }));
      const fr = (r.fotos ?? []).find(x => x.zona === 'FRENTE') ?? r.fotos?.[0];
      const frente = fr ? await im.fotoConTrazas(r, fr).catch(() => null) : null;
      datos = await mx.generarModeloXlsx(r, listas, { ...logos, planta: v.planta, seccion: v.seccion, fs: (v as { fs?: Uint8Array }).fs, frente: frente ?? undefined, con3d: !!img3d?.caja && !!v.planta });
    }
    const { nombreModelo } = await import('../export/modelo');
    return { datos, nombre: nombreModelo(r, tipo) };
  };
  /** Paquete para la carpeta de OneDrive (MAPEOS LUDWIG): PDF y Excel del reporte modelo, base de datos en Excel con
   *  todos los mapeos y las fotos tal cual se guardaron (sin volver a comprimirlas) más una copia con las trazas.
   *  Con el puente de Google configurado sale solo (sin menús ni permisos); si no, por el menú Compartir. */
  const prepararPaquete = async () => {
    setMsgE('Generando la vista 3D…');
    const cz = calcular(r).zonas, img3d = await (await import('../export/imagenes3d')).imagenes3d(r, { HI: cz.HI.total, CORONA: cz.CORONA.total, HD: cz.HD.total }).catch(() => null);
    setMsgE('Generando el PDF del reporte modelo…');
    const pdf = await generarModelo('pdf', img3d);
    setMsgE('Generando el Excel del reporte modelo…');
    const xls = await generarModelo('xlsx', img3d);
    setMsgE('Generando la base de datos en Excel…');
    const [{ listarReportes }, { fila, FILTRO_VACIO }, { excelDe }] = await Promise.all([import('../store'), import('../panel/centro'), import('../panel/vistas')]);
    const todos = (await listarReportes()).map(migrar);
    const base = await excelDe(todos.map(x => fila(x, listas)), FILTRO_VACIO);
    // nombre = LABOR + PK inicio a PK final (sin hora): si reenvía el mismo reporte corregido, reemplaza al de la carpeta.
    // La base de datos sí lleva fecha y hora (cada celular tiene la suya).
    const hoy = new Date(), dd = (n: number) => String(n).padStart(2, '0');
    const f8 = `${hoy.getFullYear()}-${dd(hoy.getMonth() + 1)}-${dd(hoy.getDate())}`, hm = `${dd(hoy.getHours())}${dd(hoy.getMinutes())}`;
    const raiz = (await import('../export/modelo')).nombreLabor(r), sello = (n: string) => n; // mismo nombre = el reporte corregido reemplaza al anterior en la carpeta
    const archivos: ArchivoEnvio[] = [
      { datos: pdf.datos, nombre: sello(pdf.nombre), tipo: MIME_PDF }, { datos: xls.datos, nombre: sello(xls.nombre), tipo: MIME_XLSX },
      { datos: base, nombre: `BASE DE DATOS MAPEOS ${f8} ${hm}.xlsx`, tipo: MIME_XLSX },
    ];
    setMsgE('Preparando las fotos en calidad completa…');
    const im = await import('../export/imagenes');
    for (const [i, ft] of (r.fotos ?? []).entries()) {
      const z = String(ft.zona).replace(/[^\w]+/g, ' '), n = `${raiz} foto${i + 1} ${z}`;
      archivos.push({ datos: bytesDeDataUrl(ft.data), nombre: `${n}.jpg`, tipo: MIME_JPG });
      const tr = await im.fotoConTrazas(r, ft, 8000).catch(() => null); // mismo tamaño que la original
      if (tr) archivos.push({ datos: tr, nombre: `${n}_con_trazas.jpg`, tipo: MIME_JPG });
    }
    const nf = (r.fotos ?? []).length, mb = archivos.reduce((s2, a) => s2 + a.datos.length, 0) / 1048576;
    const resumen = `${archivos.length} archivos (${mb.toFixed(1)} MB): PDF y Excel del reporte modelo, base de datos con ${todos.length} mapeo${todos.length === 1 ? "" : "s"}${nf ? ` y ${nf} foto${nf > 1 ? 's' : ''} (original y con trazas)` : ', sin fotos'}`;
    return { archivos, raiz, resumen, titulo: `${r.labor || 'labor'} ${r.desde ?? ''}-${r.hasta ?? ''} ${r.fecha || ''}`.replace(/\s+/g, ' ').trim() };
  };
  type Paquete = Awaited<ReturnType<typeof prepararPaquete>> & { extra?: Record<string, unknown> };
  /** Solo el PDF del formato AESA (nombre distinto al modelo Marcobre: LABOR PK … FORMATO AESA.pdf). */
  const paqueteAesa = async (): Promise<Paquete> => {
    setMsgE('Generando el PDF del formato AESA…');
    const cz = calcular(r).zonas, img3d = await (await import('../export/imagenes3d')).imagenes3d(r, { HI: cz.HI.total, CORONA: cz.CORONA.total, HD: cz.HD.total }).catch(() => null);
    const plantilla = await fetch('./plantilla/formato.pdf').then(x => { if (!x.ok) throw new Error('No se encontró la plantilla'); return x.arrayBuffer(); });
    const datos = await (await import('../export/pdf')).generarPdf(r, plantilla, img3d, listas);
    const { nombreAesa, nombreLabor } = await import('../export/modelo');
    // con el flujo: además va a Registro de mapeos/año/mes/LABOR junto a su V.G., con el mismo nombre y número de estación
    // (el flujo consulta la BD sin escribir en ella: número y nombre de la labor que ya usa la base)
    let extra: Record<string, unknown> | undefined, resumen = 'PDF del formato AESA';
    if (listas.flujoUrl && pk(r.desde ?? '') != null) {
      const rr = await laborFija(r), { filaBD } = await import('../export/bdGeo'), vg = await import('../export/vg'), d = vg.destinoVGFlujo(rr);
      extra = { tipo: 'aesa', fila: { ...filaBD(rr), _consultar: true }, aesa: { carpeta: d.carpeta, nombre: d.pdf } };
      resumen = `PDF del formato AESA (también a ${vg.destinoVG(rr).carpeta.replace(/^5\. Mapeos\//, '')}, junto a su V.G.)`;
    }
    return { archivos: [{ datos, nombre: nombreAesa(r, 'pdf'), tipo: MIME_PDF }], raiz: nombreLabor(r), resumen, titulo: nombreLabor(r), extra };
  };
  /** Envío automático: flujo de Power Automate de la empresa (o el puente antiguo). */
  const urlCarpeta = listas.flujoUrl || listas.puenteUrl;
  /** Envío automático por el puente. `grupos` = solo lo que faltó en un intento anterior. */
  const porPuente = async (p: Paquete, grupos?: ArchivoEnvio[][]) => {
    const od = await import('../export/onedrive'), carpeta = listas.carpetaOneDrive?.trim() || od.CARPETA_DEFECTO;
    const guardar = async (g: ArchivoEnvio[][], por: string) => {
      await od.encolar(carpeta, p.titulo, g, p.extra);
      setMsgE(`📥 Guardado en el celular (${por}). Se enviará solo a la carpeta ${carpeta} apenas haya señal, aunque cierre la app.`);
    };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { await guardar(grupos ?? od.lotes(p.archivos), 'sin conexión'); return; }
    try {
      const n = await od.enviarACarpeta(urlCarpeta!, carpeta, p.titulo, p.archivos, setMsgE, grupos, p.extra);
      setMsgE(`✅ ENVIADO a la carpeta ${carpeta}: ${p.resumen}. ${n > 1 ? `Salió en ${n} partes. ` : ''}Llega a la carpeta en unos minutos.`);
    } catch (e) {
      if (e instanceof od.PuenteAntiguo) {
        setMsgE('El puente de Google aún no está actualizado para enviar a la carpeta. Mientras tanto se abre el menú Compartir.');
        const res = await entregarVarios(p.archivos, p.raiz);
        if (res === 'tocar') setListoVarios({ archivos: p.archivos, carpeta: p.raiz, resumen: p.resumen });
        return;
      }
      if (e instanceof od.EnvioIncompleto) { await guardar(e.faltan, 'se cortó la señal'); return; }
      setMsgE(`❌ FALLÓ EL ENVÍO: ${(e as Error).message} Vuelva a tocar el botón.`);
    }
  };
  const enviarCarpeta = async (cual: 'aesa' | 'marcobre' = 'marcobre') => {
    setListo(null); setListoVarios(null);
    try {
      const p = cual === 'aesa' ? await paqueteAesa() : await prepararPaquete();
      if (urlCarpeta) { await porPuente(p); return; }
      const res = await entregarVarios(p.archivos, p.raiz);
      if (res === 'tocar') { setListoVarios({ archivos: p.archivos, carpeta: p.raiz, resumen: p.resumen }); setMsgE(`Listo: ${p.resumen}. Toque el botón para enviarlos.`); return; }
      setMsgE(`${res === 'descargado' ? 'Descargados' : 'Enviados'}: ${p.resumen}.${res === 'compartido' ? ' En el menú elija OneDrive y la carpeta MAPEOS.' : ''}`);
    } catch (e) { setMsgE(`❌ FALLÓ EL ENVÍO: no se pudo preparar (${(e as Error).message ?? String(e)}).`); }
  };
  /** BD-GEOMECÁNICA: manda solo la fila del mapeo; el flujo la escribe en la tabla BDMAPEO (misma labor + PK = reemplaza). */
  const enviarBD = async () => {
    setListo(null); setListoVarios(null);
    if (!listas.flujoUrl) { setMsgE('Para llenar la base hace falta la dirección del envío (Power Automate) en ⚙️.'); return; }
    try {
      const od = await import('../export/onedrive'), { filaBD } = await import('../export/bdGeo'), { nombreLabor } = await import('../export/modelo');
      const rb = await laborFija(r);
      const fila = filaBD(rb), carpeta = listas.carpetaOneDrive?.trim() || od.CARPETA_DEFECTO, titulo = `BD ${nombreLabor(rb)}`, extra = { tipo: 'bd', fila };
      if (fila['Progresiva - Desde'] == null) { setMsgE('Falta el PK "Desde" del mapeo: sin él no se puede ubicar la fila en la base.'); return; }
      const guardar = async (por: string) => { await od.encolar(carpeta, titulo, [], extra); setMsgE(`📥 Guardado en el celular (${por}). La base se llenará sola apenas haya señal.`); };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { await guardar('sin conexión'); return; }
      setMsgE('Enviando a la base de datos…');
      try { await od.enviarACarpeta(listas.flujoUrl, carpeta, titulo, [], undefined, [], extra); }
      catch (e) { if (/sin conexión/i.test((e as Error).message)) { await guardar('se cortó la señal'); return; } throw e; }
      setMsgE(`✅ ENVIADO a la base: ${nombreLabor(rb)}. Si ese PK ya estaba, se reemplaza. Llega en uno o dos minutos.${fila['_rampa'] && r.tipoLabor === 'CAMARA' && fila['_pkRampa'] == null ? ' Ojo: falta el PK de la rampa en el empalme; sin él el tipo proyectado de Systra queda en blanco.' : ''}`);
    } catch (e) { setMsgE(`❌ FALLÓ EL ENVÍO a la base: ${(e as Error).message} Vuelva a tocar BD-GEOMECÁNICA.`); }
  };
  /** ENVIAR MAPEO AL CAD DE GEOMECÁNICA: el flujo junta los levantamientos de Topografía y el proceso en la nube dibuja el avance
   *  con estructuras y sombreado en MAPEOS APLICATIVO NORTE/SUR.dwg (4. Plano geomecánico/año/mes). Mismo PK inicial = reemplaza. */
  const [ticCAD, setTicCAD] = useState(0);
  const enviarCAD = async () => {
    setListo(null); setListoVarios(null);
    if (!listas.flujoUrl) { setMsgE('Para enviar al CAD hace falta la dirección del envío (Power Automate) en ⚙️.'); return; }
    try {
      const od = await import('../export/onedrive'), cad = await import('../export/cad'), { nombreLabor } = await import('../export/modelo');
      const falta = cad.faltaCAD(r); if (falta) { setMsgE(falta); return; }
      const ped = cad.pedidoCAD(r), extra = { tipo: 'cad', cad: ped };
      const { anotarEnvioCAD } = await import('../export/cadResultado');
      const anotar = () => { anotarEnvioCAD({ id: ped.id, labor: ped.mapeo.labor, desde: ped.mapeo.desde, hasta: ped.mapeo.hasta, enviado: new Date().toISOString(), aviso: ped.aviso, pedido: ped }); setTicCAD(t => t + 1); };
      const carpeta = listas.carpetaOneDrive?.trim() || od.CARPETA_DEFECTO, titulo = `CAD ${nombreLabor(r)}`;
      const guardar = async (por: string) => { await od.encolar(carpeta, titulo, [], extra); anotar(); setMsgE(`📥 Guardado en el celular (${por}). Se enviará al CAD apenas haya señal.`); };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { await guardar('sin conexión'); return; }
      setMsgE('Enviando al CAD de geomecánica…');
      try { await od.enviarACarpeta(listas.flujoUrl, carpeta, titulo, [], undefined, [], extra); }
      catch (e) { if (/sin conexión/i.test((e as Error).message)) { await guardar('se cortó la señal'); return; } throw e; }
      anotar();
      setMsgE('✅ ENVIADO al CAD. En 1 a 3 minutos el resultado sale aquí abajo (y en Teams): DIBUJADO, "AÚN NO DIBUJADA POR TOPOGRAFÍA" o el error. Si Topografía da otro avance, se corrige solo en la base.');
    } catch (e) { setMsgE(`❌ FALLÓ EL ENVÍO al CAD: ${(e as Error).message} Vuelva a tocar ENVIAR MAPEO AL CAD.`); }
  };
  /** 🔁 Volver a enviar un envío al CAD que no se dibujó (mismo pedido, otro id y otra clave; reemplaza al anterior en la lista). */
  const reenviarCAD = async (e: import('../export/cadResultado').EnvioCAD) => {
    if (!e.pedido) { await enviarCAD(); return; }          // envíos antiguos sin pedido guardado: se rearma con este mapeo
    if (!listas.flujoUrl) { setMsgE('Para enviar al CAD hace falta la dirección del envío (Power Automate) en ⚙️.'); return; }
    try {
      const od = await import('../export/onedrive'), { anotarEnvioCAD, pedidoReenvio } = await import('../export/cadResultado');
      const ped = pedidoReenvio(e.pedido as import('../export/cad').PedidoCAD), extra = { tipo: 'cad', cad: ped };
      const carpeta = listas.carpetaOneDrive?.trim() || od.CARPETA_DEFECTO, titulo = `CAD ${e.labor}`;
      const anotar = () => { anotarEnvioCAD({ id: ped.id, labor: e.labor, desde: e.desde, hasta: e.hasta, enviado: new Date().toISOString(), aviso: ped.aviso, pedido: ped }, e.id); setTicCAD(t => t + 1); };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { await od.encolar(carpeta, titulo, [], extra); anotar(); setMsgE('📥 Guardado en el celular (sin conexión). Se reenviará al CAD apenas haya señal.'); return; }
      try { await od.enviarACarpeta(listas.flujoUrl, carpeta, titulo, [], undefined, [], extra); }
      catch (x) { if (/sin conexión/i.test((x as Error).message)) { await od.encolar(carpeta, titulo, [], extra); anotar(); setMsgE('📥 Guardado en el celular (se cortó la señal). Se reenviará al CAD apenas haya señal.'); return; } throw x; }
      anotar();
      setMsgE(`✅ REENVIADO al CAD: ${e.labor}. En 1 a 3 minutos el resultado sale aquí abajo.`);
    } catch (x) { setMsgE(`❌ FALLÓ EL REENVÍO al CAD: ${(x as Error).message}`); }
  };
  /** Aviso "¿no será…?" cuando la labor escrita no es conocida pero se parece a una (el usuario decide). */
  const [dudaLabor, setDudaLabor] = useState<{ escrito: string; sugerida: string } | null>(null);
  const confirmadas = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem('lk-labores-confirmadas') ?? '{}'); } catch { return {}; } };

  /** Regla del usuario (20-dic): la misma labor escrita distinto ("CMC 702" / "CMC 702 SW") usa el PRIMER nombre que se usó. */
  const laborFija = async (rep: Reporte): Promise<Reporte> => {
    if (!esCamara(rep) || !rep.labor?.trim()) return rep;
    const { primeraLabor } = await import('../core/labores');
    const { leerConfig } = await import('../store');
    let usadas: string[] = []; try { usadas = JSON.parse(localStorage.getItem('lk-labores-usadas') || '[]'); } catch { /* vacío */ }
    const hist = (await leerConfig<Reporte[]>('historialBD').catch(() => undefined)) ?? [];
    const nombre = primeraLabor(rep.labor.trim(), [...usadas, ...hist.map(h => h.labor), ...listas.labores]);
    if (!usadas.some(u => u === nombre)) localStorage.setItem('lk-labores-usadas', JSON.stringify([...usadas, nombre]));
    return nombre === rep.labor ? rep : { ...rep, labor: nombre };
  };  /** REPORTE BD MARCOBRE: llena la fila de la BD y el V.G. de la supervisión; el flujo lo guarda en Registro de mapeos/año/mes/labor
   *  con el número de estación que le da la BD (mismo número en los dos). carpetaLabor = la que el usuario eligió en el aviso. */
  const enviarVG = async (carpetaLabor?: string) => {
    setListo(null); setListoVarios(null); setDudaLabor(null);
    if (!listas.flujoUrl) { setMsgE('Para enviar el V.G. hace falta la dirección del envío (Power Automate) en ⚙️.'); return; }
    try {
      const od = await import('../export/onedrive'), { filaBD } = await import('../export/bdGeo'), vg = await import('../export/vg');
      const { leerConfig } = await import('../store');
      if (pk(r.desde ?? '') == null) { setMsgE('Falta el PK "Desde" del mapeo: sin él no se puede ubicar la fila en la base.'); return; }
      // ¿la labor escrita es conocida? (BD importada + listas). Si se parece a otra, solo se avisa.
      if (!carpetaLabor) { const rf = await laborFija(r); if (rf.labor !== r.labor) carpetaLabor = rf.labor; }
      if (!carpetaLabor && esCamara(r)) {
        const hist = (await leerConfig<Reporte[]>('historialBD').catch(() => undefined)) ?? [];
        const { sugerirLabor } = await import('../core/labores');
        const sug = sugerirLabor(r.labor, [...hist.map(h => h.labor), ...listas.labores]);
        const n = vg.normalizarNombre(r.labor);
        if (sug && confirmadas()[n] == null) { setDudaLabor({ escrito: n, sugerida: sug }); setMsgE(null); return; }
        if (sug && confirmadas()[n]) carpetaLabor = confirmadas()[n];
      }
      const rr = carpetaLabor ? { ...r, labor: carpetaLabor } : await laborFija(r);
      const fila = filaBD(rr), destino = vg.destinoVG(rr), flujo = vg.destinoVGFlujo(rr);
      setMsgE('Preparando el V.G. con la foto frontal…');
      const fr = (r.fotos ?? []).find(f => f.zona === 'FRENTE');
      const limpia = fr ? await (await import('../export/imagenes')).fotoLimpia(fr) : null;
      // la plantilla V.G. está en SharePoint (_SISTEMA LK): el flujo la copia y la llena con estos datos
      const fotoB64 = limpia ? od.base64(limpia.jpg) : '';
      const datos = vg.datosVG(rr, limpia ? { ...limpia, b64: fotoB64, trazas: fr?.trazas } : null);
      // la foto frontal ya va dentro del V.G.: no se manda suelta (el .jpeg/.pdf de la carpeta es la ficha AESA)
      const extra = { tipo: 'vg', fila, vg: { carpeta: flujo.carpeta, xlsx: { nombre: flujo.xlsx }, datos, foto: null } };
      const carpeta = listas.carpetaOneDrive?.trim() || od.CARPETA_DEFECTO, titulo = `VG ${destino.carpeta}`;
      const guardar = async (por: string) => { await od.encolar(carpeta, titulo, [], extra); setMsgE(`📥 Guardado en el celular (${por}). El V.G. y la base se llenarán solos apenas haya señal.`); };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { await guardar('sin conexión'); return; }
      setMsgE('Enviando el V.G. y la fila de la base…');
      try { await od.enviarACarpeta(listas.flujoUrl, carpeta, titulo, [], undefined, [], extra); }
      catch (e) { if (/sin conexión/i.test((e as Error).message)) { await guardar('se cortó la señal'); return; } throw e; }
      setMsgE(`✅ ENVIADO el V.G. a ${destino.carpeta.replace(/^5\. Mapeos\//, '')} y la fila a la base. El número de estación es el siguiente de la BD (el mismo en los dos). Llega en uno o dos minutos.${fr ? '' : ' Ojo: el mapeo no tiene foto del frente; el V.G. va sin foto.'}`);
    } catch (e) { setMsgE(`❌ FALLÓ EL ENVÍO del V.G.: ${(e as Error).message} Vuelva a tocar REPORTE BD MARCOBRE.`); }
  };
  const bajar = async (tipo: 'xlsx' | 'pdf', modelo = false) => {
    setMsg('Generando…'); setListo(null);
    try {
      // vista 3D antes del desatado (si el equipo no tiene WebGL, el reporte sale con la planta 2D)
      setMsg('Generando la vista 3D…');
      const cz = calcular(r).zonas, img3d = await (await import('../export/imagenes3d')).imagenes3d(r, { HI: cz.HI.total, CORONA: cz.CORONA.total, HD: cz.HD.total }).catch(() => null);
      setMsg('Generando…');
      if (modelo) {
        const { datos, nombre } = await generarModelo(tipo, img3d);
        const mime = tipo === 'xlsx' ? MIME_XLSX : MIME_PDF, t = tipo === 'xlsx' ? 'Excel' : 'PDF';
        const rp = rampaDe(r), aviso = !rp ? ' Ojo: sin cobertura (marque la rampa).' : '';
        const res = await entregar(datos, nombre, mime);
        if (res === 'tocar') { setListo({ datos, nombre, mime, tipo: `${t} del reporte modelo` }); setMsg(`Listo. Toque el botón para guardar o enviar.${aviso}`); return; }
        setMsg(res === 'descargado' ? 'Archivo descargado.' + aviso : aviso.trim() || null);
        return;
      }
      const plantilla = await fetch(`./plantilla/formato.${tipo}`).then(x => { if (!x.ok) throw new Error('No se encontró la plantilla'); return x.arrayBuffer(); });
      let aviso = '';
      const vistas = tipo === 'xlsx' ? await (await import('../export/imagenes')).vistasPng(r, false, img3d?.caja, listas).catch(e => ({ errores: [String(e)] } as { errores: string[]; planta?: undefined; seccion?: undefined })) : null;
      if (vistas && r.familias.some(f => f.dip != null && f.dipdir != null) && (!vistas.planta || !vistas.seccion))
        aviso = ` Ojo: el Excel salió sin ${!vistas.planta && !vistas.seccion ? 'las vistas' : !vistas.planta ? 'la vista en planta' : 'la vista en sección'}${vistas.errores?.length ? ` (${vistas.errores.join('; ')})` : '; revise azimut, ancho y alto'}.`;
      const datos = tipo === 'xlsx' ? await (await import('../export/xlsx')).generarXlsx(r, plantilla, vistas ?? {}, listas) : await (await import('../export/pdf')).generarPdf(r, plantilla, img3d, listas);
      const nombre = (await import('../export/modelo')).nombreAesa(r, tipo), mime = tipo === 'xlsx' ? MIME_XLSX : MIME_PDF;
      const res = await entregar(datos, nombre, mime);
      if (res === 'tocar') { setListo({ datos, nombre, mime, tipo: tipo === 'xlsx' ? 'Excel' : 'PDF' }); setMsg(`Listo. Toque el botón para guardar o enviar el ${tipo === 'xlsx' ? 'Excel' : 'PDF'}.${aviso}`); return; }
      setMsg(res === 'descargado' ? 'Archivo descargado.' + aviso : aviso.trim() || null);
    } catch (e) {
      const m = (e as Error).message ?? String(e);
      // Versión nueva publicada con la app abierta: faltan los archivos de la versión anterior. Se recarga y queda lista.
      if (/dynamically imported module|Importing a module script failed|error loading dynamically|Failed to fetch/i.test(m)) {
        setMsg('La app se actualizó: recargando… vuelva a tocar Descargar.'); setTimeout(() => location.reload(), 800); return;
      }
      setMsg(`No se pudo generar: ${m}`);
    }
  };
  return (<>
    <section className="tarjeta">
      <h3>Color de la letra <small className="tenue">con qué color se llenan los reportes</small></h3>
      <div className="segmentos">
        <button type="button" aria-pressed={color === 'azul'} className={color === 'azul' ? 'sel' : ''} onClick={() => { ponerTinta('azul'); setColor('azul'); }}>Azul (lapicero)</button>
        <button type="button" aria-pressed={color === 'negro'} className={color === 'negro' ? 'sel' : ''} onClick={() => { ponerTinta('negro'); setColor('negro'); }}>Negro</button>
      </div>
      <p className="tenue">Use Negro si la impresora no tiene tinta azul. Queda guardado para los siguientes reportes.</p>
    </section>
    <section className="tarjeta enviar-carpeta">
      <h3>📤 Enviar a la carpeta MAPEOS <small className="tenue">OneDrive · 08 Geomecánica</small></h3>
      <p className="tenue">{urlCarpeta
        ? <>Con un toque manda el PDF del formato AESA, o el PDF y el Excel del modelo Marcobre con la base de datos en Excel con todos sus mapeos y las fotos en calidad completa a la carpeta <b>{listas.carpetaOneDrive?.trim() || 'MAPEOS LUDWIG'}</b>. Sin menús ni permisos. Necesita señal o wifi.</>
        : <>Manda de una vez el PDF y el Excel del reporte modelo, la base de datos en Excel con todos sus mapeos y las fotos en calidad completa. En el menú que se abre elija OneDrive y la carpeta MAPEOS LUDWIG. Para que salga solo, ponga la URL del puente en ⚙️.</>}</p>
      <div className="lista-envio">
        <button className="btn primario" onClick={() => enviarCarpeta('aesa')}><span className="ic">📄</span><span><b>PDF AESA</b><small>Formato AESA en PDF: junto a su V.G. y copia en MAPEOS LUDWIG</small></span></button>
        <button className="btn primario" onClick={() => enviarCarpeta('marcobre')}><span className="ic">📦</span><span><b>Modelo Marcobre</b><small>PDF y Excel del modelo, base en Excel y fotos</small></span></button>
        {listas.flujoUrl && <button className="btn primario" onClick={enviarBD}><span className="ic">🗃️</span><span><b>BD-GEOMECÁNICA</b><small>Llena la fila del mapeo en la base de datos</small></span></button>}
        {listas.flujoUrl && <button className="btn primario" onClick={enviarCAD}><span className="ic">📐</span><span><b>ENVIAR MAPEO AL CAD DE GEOMECÁNICA</b><small>Dibuja el avance con estructuras y sombreado en el plano del mes</small></span></button>}
        {listas.flujoUrl && <button className="btn primario" onClick={() => enviarVG()}><span className="ic">📑</span><span><b>REPORTE BD MARCOBRE</b><small>V.G. en Registro de mapeos (año, mes, labor) y llena la base</small></span></button>}
      </div>
      {dudaLabor && <div className="aviso-envio espera" role="alert">
        <p>La labor <b>{dudaLabor.escrito}</b> no está en la base. ¿No será <b>{dudaLabor.sugerida}</b>?</p>
        <div className="fila-envio">
          <button className="btn" onClick={() => { const c = confirmadas(); c[dudaLabor.escrito] = dudaLabor.sugerida; localStorage.setItem('lk-labores-confirmadas', JSON.stringify(c)); void enviarVG(dudaLabor.sugerida); }}>Sí, es {dudaLabor.sugerida}</button>
          <button className="btn" onClick={() => { const c = confirmadas(); c[dudaLabor.escrito] = ''; localStorage.setItem('lk-labores-confirmadas', JSON.stringify(c)); void enviarVG(dudaLabor.escrito); }}>No, es nueva: {dudaLabor.escrito}</button>
        </div>
      </div>}
      <p className="tenue">Se guardan con el nombre de la labor y sus PK (ej. RAMPA NORTE FRENTE PK 1130 a 1133.4 FORMATO AESA). Si vuelve a enviar el mismo PK, el nuevo reemplaza al anterior.</p>
      {msgE && <p className={`aviso-envio ${/^✅/.test(msgE) ? 'ok' : /^(❌|⚠️)/.test(msgE) ? 'mal' : /^📥/.test(msgE) ? 'espera' : ''}`} role="status">{msgE}</p>}
      <ResultadosCAD tic={ticCAD} reenviar={reenviarCAD} />
      {listoVarios && <button className="btn primario grande" onClick={async () => {
        const x = listoVarios; const res = await entregarVarios(x.archivos, x.carpeta);
        setListoVarios(null); setMsgE(res === 'tocar' ? 'El celular no abrió el menú. Vuelva a tocar Enviar.' : `${res === 'descargado' ? 'Descargados' : 'Enviados'}: ${x.resumen}`);
      }}>📤 Enviar los {listoVarios.archivos.length} archivos</button>}
    </section>
    <section className="tarjeta">
      <h3>1 · Formato AESA <small className="tenue">el reporte de siempre, sin combinar</small></h3>
      <div className="rejilla2">
        <button className="btn primario" onClick={() => bajar('pdf')}>📄 PDF formato</button>
        <button className="btn primario" onClick={() => bajar('xlsx')}>📊 Excel formato</button>
      </div>
      <h3>2 · Modelo Marcobre (prueba) <small className="tenue">formato + ficha VG en 1 hoja A4, con cobertura</small></h3>
      <div className="rejilla2">
        <button className="btn" onClick={() => bajar('pdf', true)}>📄 PDF modelo</button>
        <button className="btn" onClick={() => bajar('xlsx', true)}>📊 Excel modelo</button>
      </div>
      {msg && <p className="tenue">{msg}</p>}
      {listo && <button className="btn primario grande" onClick={async () => {
        const x = listo; const res = await entregar(x.datos, x.nombre, x.mime, true);
        setListo(null); setMsg(res === 'descargado' ? 'Archivo descargado.' : null);
      }}>📤 Guardar o enviar el {listo.tipo}</button>}
      {onEnviar && <button className="btn" onClick={() => onEnviar(r)}>☁️ Enviar este mapeo {listas.puenteUrl ? "al Centro de Control" : "al panel"}</button>}
      <p className="tenue">Funciona sin señal. En el celular se abre el menú para guardar o enviar por WhatsApp o correo.</p>
    </section>
  </>);
}

const ICONOS: Record<string, string> = { cab: '📋', rmr: '🪨', q: '🔢', est: '🧭', cond: '📝', sos: '🔩', fir: '✍️', ia: '💡', res: '📄' };
function Seccion({ id, titulo, resumen, abierta, setAbierta, children, listo }: { id: string; titulo: string; resumen?: string; abierta: string | null; setAbierta: (s: string | null) => void; children: React.ReactNode; listo?: boolean }) {
  const open = abierta === id;
  return (
    <section id={`sec-${id}`} className={open ? 'seccion abierta' : 'seccion'}>
      <button className="sec-cab" onClick={() => setAbierta(open ? null : id)}>
        <span className={`sec-ico${listo ? ' listo' : ''}`}>{listo ? '✓' : ICONOS[id] ?? '•'}</span>
        <span className="sec-tit">{titulo}<small className="sec-res">{resumen}</small></span><span className="sec-fl">{open ? '▾' : '▸'}</span>
      </button>
      {open && <div className="sec-cuerpo">{children}</div>}
    </section>
  );
}
function resumenRmr(c: ReturnType<typeof calcular>) {
  const t = ZONAS.map(z => c.zonas[z].total);
  if (t.every(v => v == null)) return '';
  return `RMR ${t.map(v => v ?? '—').join(' / ')}${c.tipoFinal ? ` · ST-${c.tipoFinal}` : ''}`;
}
function resumenQ(c: ReturnType<typeof calcular>) {
  const q = ZONAS.map(z => c.zonas[z].q);
  return [c.rqd != null ? `RQD ${c.rqd}` : '', q.some(v => v != null) ? `Q ${q.map(v => v ?? '—').join(' / ')}` : ''].filter(Boolean).join(' · ');
}

