// Imágenes fijas de la vista 3D (antes del desatado) para el PDF y el Excel. Solo en el navegador (WebGL);
// si el equipo no puede dibujar 3D, el reporte sale con la planta 2D de siempre.
import type { Reporte } from '../model';
import type { RmrZonas } from './croquis';
import type { Escena3 } from './escena3d';

export interface Imagenes3D {
  /** Para la mitad derecha del recuadro de la vista planta del formato (vertical, 3 : 4). */
  caja?: Uint8Array;
  /** Para la parte derecha del recuadro apaisado del reporte modelo (≈ 1.6 : 1). */
  apaisada?: Uint8Array;
  /** Imagen principal de la hoja 3D (ancha). */
  ancho?: Uint8Array;
  /** Vista desde la labor hacia el frente. */
  frente?: Uint8Array;
  esc: Pick<Escena3, 'conteo' | 'volCae' | 'pesoCae' | 'volTotal' | 'tramos' | 'L' | 'familias' | 'zi' | 'tipo'>;
}

export async function imagenes3d(r: Reporte, rmr: RmrZonas): Promise<Imagenes3D | null> {
  try {
    const [{ escena3d }, { imagen3d }] = await Promise.all([import('./escena3d'), import('./render3d')]);
    const e = escena3d(r, rmr); if (!e) return null;
    const caja = await imagen3d(e, { w: 1200, h: 1600, preset: 'lateral', tema: 'claro', correr: [-0.02, 0], zoom: 1.1, rotulos: 1.6 });
    if (!caja) return null;
    const apaisada = await imagen3d(e, { w: 1800, h: 1100, preset: 'lateral', tema: 'claro', correr: [0, -0.03], zoom: 1.02, rotulos: 1.6 });
    const ancho = await imagen3d(e, { w: 2200, h: 1100, preset: 'lateral', tema: 'claro', correr: [0.06, -0.01], zoom: 1.1, rotulos: 1.1 });
    const frente = await imagen3d(e, { w: 1000, h: 1000, preset: 'frente', tema: 'claro', capas: { anterior: false }, zoom: 1.05, rotulos: 1.7 });
    const { conteo, volCae, pesoCae, volTotal, tramos, L, familias, zi, tipo } = e;
    return { caja, apaisada: apaisada ?? undefined, ancho: ancho ?? undefined, frente: frente ?? undefined, esc: { conteo, volCae, pesoCae, volTotal, tramos, L, familias, zi, tipo } };
  } catch { return null; }
}
