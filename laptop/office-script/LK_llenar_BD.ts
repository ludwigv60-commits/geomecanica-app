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
    return "OK: estación " + fila["_ponerEstacion"] + " en Q10";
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
  const igual = (a: unknown, b: unknown) => a !== "" && a !== null && b !== null && b !== undefined && Math.abs(Number(a) - Number(b)) < 0.05;
  // Arreglo puntual de Estación (pedido del usuario): solo cambia la fila de esa labor y PK si tiene el número "de".
  const fijar = (fila as unknown as { _fijarEstacion?: { Labor: string; Desde: number; Hasta: number; de: number; a: number }[] })._fijarEstacion;
  if (Array.isArray(fijar)) {
    const iE = col("Estación");
    const hecho: string[] = [];
    for (const f of fijar) {
      let ok = false;
      for (let k = 0; k < vals.length; k++) {
        if (lab(vals[k][iL]) === lab(f.Labor) && igual(vals[k][iD], f.Desde) && igual(vals[k][iH], f.Hasta) && Number(vals[k][iE]) === Number(f.de)) {
          cuerpo.getCell(k, iE).setValue(f.a); hecho.push(`fila ${k + 10}: ${f.de}->${f.a}`); ok = true; break;
        }
      }
      if (!ok) hecho.push(`NO ENCONTRADA ${f.Labor} ${f.Desde}-${f.Hasta} (${f.de})`);
    }
    return "ESTACION: " + hecho.join("; ");
  }
  let i = -1, accion = "reemplazada";
  for (let k = 0; k < vals.length; k++) {
    if (lab(vals[k][iL]) === lab(fila["Labor"]) && igual(vals[k][iD], fila["Progresiva - Desde"]) && igual(vals[k][iH], fila["Progresiva - Hasta"])) { i = k; break; }
  }
  if (i < 0) {
    accion = "agregada";
    for (let k = 0; k < vals.length; k++) { if (vals[k][iF] === "" || vals[k][iF] === null) { i = k; break; } }
  }
  if (i < 0) { t.addRow(-1); i = vals.length; accion = "agregada al final"; }
  // Estación: correlativo por labor. Al reemplazar se conserva el de la fila; si es nueva (o estaba vacía) = mayor de esa labor + 1.
  const iE = col("Estación");
  if (iE >= 0) {
    const actual = accion === "reemplazada" ? vals[i][iE] : "";
    if (actual !== "" && actual !== null) fila["Estación"] = Number(actual);
    else {
      let max = 0;
      for (let k = 0; k < vals.length; k++) if (k !== i && lab(vals[k][iL]) === lab(fila["Labor"])) { const n = Number(vals[k][iE]); if (Number.isFinite(n) && n > max) max = n; }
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
  const filaHoja = cuerpo.getCell(i, 0).getRowIndex() + 1;
  return `OK: fila ${filaHoja} ${accion} (${fila["Labor"]} PK ${fila["Progresiva - Desde"]} a ${fila["Progresiva - Hasta"]}, estación ${fila["Estación"]}, Systra ${fila["PROYECTADO SYSTRA"] ?? "-"}) EST=${fila["Estación"]}`;
}
