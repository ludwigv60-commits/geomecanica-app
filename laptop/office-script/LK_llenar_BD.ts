// Office Script "LK_llenar_BD" (Excel en la web › Automatizar). Lo ejecuta el flujo de Power Automate
// "LK Geomecanica a MAPEOS" cuando en la app se toca BD-GEOMECÁNICA.
// Llena UNA fila de la tabla BDMAPEO (hoja BDatos) con el mapeo recibido:
//  - si ya hay una fila con la misma Labor y el mismo PK Desde–Hasta, la REEMPLAZA (solo queda la última);
//  - si no, usa la primera fila vacía de la tabla (sin Fecha) y respeta Item y las fórmulas ya puestas;
//  - solo escribe las columnas de dato; las de fórmula las calcula el Excel;
//  - columna LLENADO = "APLICATIVO" (se crea sola la primera vez) para saber de dónde vino y poder borrarla.
// Zonificación de Systra (Estudio geomecánico de Rampas y Chimeneas, Tablas 36 y 39): [PK inicio, PK fin, tipo].
// En el repositorio público va VACÍA: la tabla real se inserta solo en la copia privada que se sube a SharePoint.
const SYSTRA: { [rampa: string]: [number, number, string][] } = {}; /*SYSTRA*/

function main(workbook: ExcelScript.Workbook, filaJson: string): string {
  const fila = JSON.parse(filaJson) as { [k: string]: string | number | null };
  // V.G. recién creado por el flujo: solo poner la estación (la misma de la BD) en la celda Q10 de Hoja1
  if (fila["_ponerEstacion"] != null) {
    const h = workbook.getWorksheet("Hoja1");
    if (!h) return "ERROR: el V.G. no tiene Hoja1";
    h.getRange("Q10").setValue(Number(fila["_ponerEstacion"]));
    const vg = (JSON.parse(filaJson) as { vg?: DatosVG }).vg;
    if (!vg) return "OK: estación " + fila["_ponerEstacion"] + " en Q10";
    // V.G. armado aquí con la plantilla de SharePoint (el celular no tiene la plantilla): celdas, foto frontal y trazas editables
    const celdas = vg.celdas || {};
    for (const ref of Object.keys(celdas)) {
      const v = celdas[ref];
      if (ref !== "Q10") h.getRange(ref).setValue(v == null ? "" : v);
    }
    // Rampa Sur (y sus cámaras): la hoja coberturas calcula la columna B con la fórmula de la rampa Sur, como en los V.G. de Sur
    if (vg.rampa === "Sur") {
      const cob = workbook.getWorksheet("coberturas");
      if (cob) {
        cob.getRange("B2:B10").setValue(0);
        cob.getRange("B11").setFormulaR1C1("=+R1C8*SIN(6.84*PI()/180)");
        cob.getRange("B12:B14501").setFormulaR1C1("=+(R1C8+RC[-1]-R11C7)*SIN(6.84*PI()/180)");
      }
    }
    let n = 0;
    if (vg.foto) {
      const caja = h.getRange("A62:I75");
      const X0 = caja.getLeft(), Y0 = caja.getTop(), CW = caja.getWidth(), CH = caja.getHeight(), m = 4;
      const k = Math.min((CW - 2 * m) / vg.foto.w, (CH - 2 * m) / vg.foto.h);
      const W = vg.foto.w * k, H = vg.foto.h * k, fx = X0 + (CW - W) / 2, fy = Y0 + (CH - H) / 2;
      const img = h.addImage(vg.foto.b64);
      img.setName("Foto frontal");
      img.setLockAspectRatio(false);
      img.setLeft(fx); img.setTop(fy); img.setWidth(W); img.setHeight(H);
      for (const l of (vg.lineas || [])) {
        const ln = h.addLine(fx + l.x1 * W, fy + l.y1 * H, fx + l.x2 * W, fy + l.y2 * H, ExcelScript.ConnectorType.straight);
        ln.setName("Traza " + l.nombre);
        ln.getLineFormat().setColor(l.color);
        ln.getLineFormat().setWeight(3);
        n++;
      }
      for (const r of (vg.rotulos || [])) {
        const bw = 81, bh = 23;
        const tb = h.addTextBox(r.texto);
        tb.setName("Rótulo " + r.texto.split(":")[0]);
        tb.setLeft(fx + r.x * W - bw / 2); tb.setTop(fy + r.y * H - bh / 2); tb.setWidth(bw); tb.setHeight(bh);
        tb.setRotation(((r.ang % 360) + 360) % 360);
        tb.getFill().setSolidColor("#FFFFFF");
        tb.getLineFormat().setColor("#7F7F7F");
        tb.getLineFormat().setWeight(1);
        const tf = tb.getTextFrame();
        tf.setHorizontalAlignment(ExcelScript.ShapeTextHorizontalAlignment.center);
        tf.setVerticalAlignment(ExcelScript.ShapeTextVerticalAlignment.middle);
        tf.setLeftMargin(2); tf.setRightMargin(2); tf.setTopMargin(1); tf.setBottomMargin(1);
        const f = tf.getTextRange().getFont();
        f.setBold(true); f.setSize(11); f.setColor("#000000"); f.setName("Calibri");
      }
    }
    return "OK: V.G. lleno, estación " + fila["_ponerEstacion"] + ", " + n + " trazas";
  }
  const t = workbook.getTable("BDMAPEO");
  if (!t) return "ERROR: no existe la tabla BDMAPEO";
  const limpiar = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim();
  let enc = t.getHeaderRowRange().getValues()[0].map(limpiar);
  if (enc.indexOf("LLENADO") < 0) {
    t.addColumn(-1, null, "LLENADO");
    enc = t.getHeaderRowRange().getValues()[0].map(limpiar);
  }
  const col = (h: string) => enc.indexOf(limpiar(h));
  const cuerpo = t.getRangeBetweenHeaderAndTotal();
  const vals = cuerpo.getValues();
  const iF = col("Fecha"), iL = col("Labor"), iD = col("Progresiva - Desde"), iH = col("Progresiva - Hasta");
  const lab = (s: unknown) => String(s ?? "").toUpperCase().replace(/[\s_\-]+/g, " ").trim();
  // Misma labor aunque se escriba distinto: "CMC 702" = "CMC 702 SW" = "CMC-702SW" (se compara tipo + número de la cámara).
  const partes = (s: unknown) => {
    // misma regla que la app (core/labores.ts): "Cámara C 702", "CM-C 702", "cmc702sw", "CAM. C 702 suroeste" → CMC 702 SW
    const t = String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[._\-/\\,]+/g, " ")
      .replace(/([A-Z])(\d)/g, "$1 $2").replace(/(\d)([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim()
      .replace(/\bSUR ?OESTE\b/g, "SW").replace(/\bSUR ?ESTE\b/g, "SE").replace(/\bNOR ?OESTE\b/g, "NW").replace(/\bNOR ?ESTE\b/g, "NE")
      .replace(/\b(?:CAMARA|CAMRA|CAMAR|CAMA|CAM|CMR)\s([A-F])\b/g, "CM$1").replace(/\bCM\s([A-F])\b/g, "CM$1")
      .replace(/\b(?:CRUCERO|CRUC|CRU)\s([A-F])\b/g, "CR$1").replace(/\bCR\s([A-F])\b/g, "CR$1")
      .replace(/\b(?:CAMARA|CAMRA|CAMAR|CAMA|CAM|CMR|CRUCERO|LABOR)\b/g, " ")
      .replace(/\bNO\b/g, "NW").replace(/\bSO\b/g, "SW").replace(/\s+/g, " ").trim();
    if (/\b(NORTE|SUR)\b/.test(t)) return null; // rampas: por su nombre
    const m = /(?:^|\s)([A-Z]{2,4})?\s?(\d{3,4})(?:\s(NE|NW|SE|SW))?\b/.exec(t);
    if (!m) return null;
    const tipo = m[1] && !/^(CM|CR)$/.test(m[1]) ? m[1] : "";
    return { tipo, num: m[2], ori: m[3] || "" };
  };
  const mismaLabor = (a: unknown, b: unknown) => {
    if (lab(a) === lab(b)) return true;
    const x = partes(a), y = partes(b);
    return !!x && !!y && x.num === y.num && (x.tipo === y.tipo || !x.tipo || !y.tipo) && (x.ori === y.ori || !x.ori || !y.ori);
  };
  const igual = (a: unknown, b: unknown) => a !== "" && a !== null && b !== null && b !== undefined && Math.abs(Number(a) - Number(b)) < 0.05;
  // Arreglo puntual de Estación (pedido del usuario): solo cambia la fila de esa labor y PK si tiene el número "de".
  const fijar = (fila as unknown as { _fijarEstacion?: { Labor: string; Desde: number; Hasta: number; de: number; a: number }[] })._fijarEstacion;
  if (Array.isArray(fijar)) {
    const iE = col("Estación");
    const hecho: string[] = [];
    for (const f of fijar) {
      let ok = false;
      for (let k = 0; k < vals.length; k++) {
        if (mismaLabor(vals[k][iL], f.Labor) && igual(vals[k][iD], f.Desde) && igual(vals[k][iH], f.Hasta) && Number(vals[k][iE]) === Number(f.de)) {
          cuerpo.getCell(k, iE).setValue(f.a); hecho.push(`fila ${k + 10}: ${f.de}->${f.a}`); ok = true; break;
        }
      }
      if (!ok) hecho.push(`NO ENCONTRADA ${f.Labor} ${f.Desde}-${f.Hasta} (${f.de})`);
    }
    return "ESTACION: " + hecho.join("; ");
  }
  // Corrección de avance desde el CAD (pedido 21-dic): {"_fijarAvance":{Labor, Desde, Hasta_app, Hasta}} pone el PK "Hasta" que
  // da Topografía en la fila de esa labor y PK desde (si hay varias con ese Desde, la que tiene el Hasta de la app).
  const fa = (fila as unknown as { _fijarAvance?: { Labor: string; Desde: number; Hasta_app: number; Hasta: number } })._fijarAvance;
  if (fa && typeof fa === "object") {
    const cand: number[] = [];
    for (let k = 0; k < vals.length; k++) if (mismaLabor(vals[k][iL], fa.Labor) && igual(vals[k][iD], fa.Desde)) cand.push(k);
    const k = cand.find(c => igual(vals[c][iH], fa.Hasta_app)) ?? (cand.length === 1 ? cand[0] : -1);
    if (k < 0) return `AVANCE: NO ENCONTRADA ${fa.Labor} desde ${fa.Desde} (${cand.length} filas)`;
    const antes = vals[k][iH];
    cuerpo.getCell(k, iH).setValue(fa.Hasta);
    return `AVANCE: fila ${k + 10}: hasta ${antes} -> ${fa.Hasta}`;
  }
  // Corrección de PROYECTADO SYSTRA (pedido del usuario 21-dic): {"_fijarSystra":[{fila, de, a}]} cambia solo si la fila
  // (número de fila de la hoja) aún tiene el valor "de"; con "_pintarSystra":true pinta todas las filas con el color de su tipo.
  const fs = (fila as unknown as { _fijarSystra?: { fila: number; de: string | null; a: string }[] })._fijarSystra;
  if (Array.isArray(fs) || fila["_pintarSystra"]) {
    const iP = col("PROYECTADO SYSTRA"), fila0 = cuerpo.getCell(0, 0).getRowIndex() + 1;
    const hecho: string[] = [];
    for (const f of fs ?? []) {
      const k = f.fila - fila0;
      if (k < 0 || k >= vals.length) { hecho.push(`fila ${f.fila}: fuera de la tabla`); continue; }
      const actual = String(vals[k][iP] ?? "").trim();
      if (f.de != null && actual !== String(f.de)) { hecho.push(`fila ${f.fila}: tenía ${actual}, no ${f.de} (no se cambió)`); continue; }
      cuerpo.getCell(k, iP).setValue(f.a); vals[k][iP] = f.a; hecho.push(`fila ${f.fila}: ${actual || "-"}->${f.a}`);
    }
    let pintadas = 0;
    if (fila["_pintarSystra"]) for (let k = 0; k < vals.length; k++) { if (pintarSystra(cuerpo.getCell(k, iP), vals[k][iP])) pintadas++; }
    return "SYSTRA: " + hecho.length + " cambios; " + pintadas + " pintadas. " + hecho.join("; ");
  }
  let i = -1, accion = "reemplazada";
  for (let k = 0; k < vals.length; k++) {
    if (mismaLabor(vals[k][iL], fila["Labor"]) && igual(vals[k][iD], fila["Progresiva - Desde"]) && igual(vals[k][iH], fila["Progresiva - Hasta"])) { i = k; break; }
  }
  // Solo consultar (botón PDF AESA): qué número de estación y qué nombre de labor tendría este mapeo, SIN escribir en la base.
  if (fila["_consultar"]) {
    let nombre = String(fila["Labor"] ?? "");
    if (!/^RP\s+(NORTE|SUR)$/.test(lab(nombre))) {
      for (let k = 0; k < vals.length; k++) {
        const v = vals[k][iL];
        if (v !== "" && v !== null && vals[k][iF] !== "" && vals[k][iF] !== null && mismaLabor(v, nombre)) { nombre = String(v); break; }
      }
    }
    const iE = col("Estación");
    let est = i >= 0 ? Number(vals[i][iE]) : NaN;
    if (!(est > 0)) {
      let max = 0;
      for (let k = 0; k < vals.length; k++) if (k !== i && mismaLabor(vals[k][iL], nombre)) { const n = Number(vals[k][iE]); if (Number.isFinite(n) && n > max) max = n; }
      est = max + 1;
    }
    return `CONSULTA (${i >= 0 ? "ya está en la base" : "aún no está en la base"}) LAB=${carpetaDe(nombre)} EST=${est}`;
  }
  if (i < 0) {
    accion = "agregada";
    for (let k = 0; k < vals.length; k++) { if (vals[k][iF] === "" || vals[k][iF] === null) { i = k; break; } }
  }
  if (i < 0) { t.addRow(-1); i = vals.length; accion = "agregada al final"; }
  // Nombre de la labor: se queda el PRIMERO que se usó en la base para esa labor (no se crea otra con otro nombre).
  if (!/^RP\s+(NORTE|SUR)$/.test(lab(fila["Labor"]))) {
    for (let k = 0; k < vals.length; k++) {
      if (k !== i || accion === "reemplazada") {
        const v = vals[k][iL];
        if (v !== "" && v !== null && (vals[k][iF] !== "" && vals[k][iF] !== null) && mismaLabor(v, fila["Labor"])) { fila["Labor"] = String(v); break; }
      }
    }
  }
  // Estación: correlativo por labor. Al reemplazar se conserva el de la fila; si es nueva (o estaba vacía) = mayor de esa labor + 1.
  const iE = col("Estación");
  if (iE >= 0) {
    const actual = accion === "reemplazada" ? vals[i][iE] : "";
    if (actual !== "" && actual !== null) fila["Estación"] = Number(actual);
    else {
      let max = 0;
      for (let k = 0; k < vals.length; k++) if (k !== i && mismaLabor(vals[k][iL], fila["Labor"])) { const n = Number(vals[k][iE]); if (Number.isFinite(n) && n > max) max = n; }
      fila["Estación"] = max + 1;
    }
  }
  // PROYECTADO SYSTRA: tipo de roca que Systra proyecta para el PK inicial (solo rampas Norte y Sur).
  // Cámaras: Systra no las zonifica; se usa el tramo de la rampa en el PK del empalme (_pkRampa, de la app).
  const rpL = /^RP\s+(NORTE|SUR)$/.exec(lab(fila["Labor"]));
  const rampa = rpL ? (rpL[1] === "NORTE" ? "Norte" : "Sur") : String(fila["_rampa"] ?? "");
  const pkD = rpL ? Number(fila["Progresiva - Desde"]) : (fila["_pkRampa"] === null || fila["_pkRampa"] === undefined ? NaN : Number(fila["_pkRampa"]));
  if (SYSTRA[rampa] && Number.isFinite(pkD)) {
    const tramos = SYSTRA[rampa];
    const tr = tramos.find(x => pkD >= x[0] && pkD < x[1]);
    if (tr) fila["PROYECTADO SYSTRA"] = tr[2];
  }
  // al reemplazar, primero se vacían las estructuras anteriores (pudo tener más familias)
  for (let n = 1; n <= 5; n++) {
    for (const h of [`Buzamiento (Familia ${n})`, `/D. Buz (Familia ${n})`, `Descripcion (Familia ${n})`]) {
      const c = col(h); if (c >= 0) cuerpo.getCell(i, c).setValue("");
    }
  }
  for (const h of Object.keys(fila)) {
    const c = col(h); if (c < 0) continue;
    let v = fila[h];
    if (h === "Fecha" && typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
      const [y, m, d] = v.split("-").map(Number);
      v = (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000; // número de fecha de Excel
    }
    const celda = cuerpo.getCell(i, c);
    celda.setValue(v === null ? "" : v);
    if (h === "Fecha" && typeof v === "number") celda.setNumberFormat("dd/mm/yyyy"); // la fila vacía viene en General
  }
  // PROYECTADO SYSTRA con el color de su tipo de roca, como lo pinta la supervisión (las filas nuevas no tienen formato condicional)
  const iP = col("PROYECTADO SYSTRA");
  if (iP >= 0 && fila["PROYECTADO SYSTRA"] != null) pintarSystra(cuerpo.getCell(i, iP), fila["PROYECTADO SYSTRA"]);
  const filaHoja = cuerpo.getCell(i, 0).getRowIndex() + 1;
  return `OK: fila ${filaHoja} ${accion} (${fila["Labor"]} PK ${fila["Progresiva - Desde"]} a ${fila["Progresiva - Hasta"]}, estación ${fila["Estación"]}, Systra ${fila["PROYECTADO SYSTRA"] ?? "-"}) LAB=${carpetaDe(String(fila["Labor"]))} EST=${fila["Estación"]}`;
}

// Datos del V.G. que manda la app cuando el celular no tiene la plantilla (coordenadas de 0 a 1 sobre la foto)
interface DatosVG {
  rampa?: string;
  celdas?: { [ref: string]: string | number | null };
  foto?: { b64: string; w: number; h: number } | null;
  lineas?: { x1: number; y1: number; x2: number; y2: number; color: string; nombre: string }[];
  rotulos?: { x: number; y: number; ang: number; texto: string }[];
}

/** Nombre de la carpeta de la labor en Registro de mapeos (igual que la app): "RP Norte" → "RAMPA NORTE"; cámaras en mayúsculas, sin tildes ni signos ("cma-579se" → "CMA 579 SE"). */
function carpetaDe(labor: string): string {
  const t = String(labor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[._\-/\\,]+/g, " ")
    .replace(/([A-Z])(\d)/g, "$1 $2").replace(/(\d)([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim();
  const rp = /^(?:RP|RAMPA)\s+(NORTE|SUR)$/.exec(t);
  return rp ? "RAMPA " + rp[1] : t;
}

/** Color del tipo de roca como lo pinta la supervisión en la BD. Devuelve true si pintó. */
function pintarSystra(cel: ExcelScript.Range, tipo: unknown): boolean {
  const COLOR: { [t: string]: [string, string] } = { "I/II": ["#0000FF", "#FFFFFF"], "I-II": ["#0000FF", "#FFFFFF"], "IIIA": ["#FFFF00", "#000000"], "IIIB": ["#FFC000", "#000000"], "IV": ["#FF0000", "#000000"], "V": ["#FF33CC", "#000000"] };
  const cp = COLOR[String(tipo ?? "").trim().toUpperCase()];
  if (!cp) return false;
  cel.getFormat().getFill().setColor(cp[0]); cel.getFormat().getFont().setColor(cp[1]);
  return true;
}
