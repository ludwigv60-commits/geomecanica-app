// Office Script "LK_llenar_BD" (Excel en la web › Automatizar). Lo ejecuta el flujo de Power Automate
// "LK Geomecanica a MAPEOS" cuando en la app se toca BD-GEOMECÁNICA.
// Llena UNA fila de la tabla BDMAPEO (hoja BDatos) con el mapeo recibido:
//  - si ya hay una fila con la misma Labor y el mismo PK Desde–Hasta, la REEMPLAZA (solo queda la última);
//  - si no, usa la primera fila vacía de la tabla (sin Fecha) y respeta Item y las fórmulas ya puestas;
//  - solo escribe las columnas de dato; las de fórmula las calcula el Excel;
//  - columna LLENADO = "APLICATIVO" (se crea sola la primera vez) para saber de dónde vino y poder borrarla.
function main(workbook: ExcelScript.Workbook, filaJson: string): string {
  const fila = JSON.parse(filaJson) as { [k: string]: string | number | null };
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
  let i = -1, accion = "reemplazada";
  for (let k = 0; k < vals.length; k++) {
    if (lab(vals[k][iL]) === lab(fila["Labor"]) && igual(vals[k][iD], fila["Progresiva - Desde"]) && igual(vals[k][iH], fila["Progresiva - Hasta"])) { i = k; break; }
  }
  if (i < 0) {
    accion = "agregada";
    for (let k = 0; k < vals.length; k++) { if (vals[k][iF] === "" || vals[k][iF] === null) { i = k; break; } }
  }
  if (i < 0) { t.addRow(-1); i = vals.length; accion = "agregada al final"; }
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
  return `OK: fila ${filaHoja} ${accion} (${fila["Labor"]} PK ${fila["Progresiva - Desde"]} a ${fila["Progresiva - Hasta"]})`;
}
