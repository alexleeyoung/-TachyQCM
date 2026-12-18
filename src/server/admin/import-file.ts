import "server-only";

import ExcelJS from "exceljs";
import Papa from "papaparse";

import { COLUMN_HELP, COLUMN_KEYS, COLUMN_TITLES, REQUIRED_COLUMNS } from "@/lib/admin/import/columns";
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from "@/lib/admin/import/parse";
import { normalizeSearch } from "@/lib/sessions/exam-filters";

// Spreadsheet files of the import (admin part 8): read a .xlsx / .csv into a table of
// texts, and write a table back (template and exam export).

export type ReadResult = { ok: true; table: string[][] } | { ok: false; error: string };

/** A sheet much longer than the import limit is refused before reading it cell by cell. */
const MAX_SHEET_ROWS = MAX_IMPORT_ROWS * 4;

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

function isZip(bytes: Uint8Array): boolean {
  return bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

/** UTF-8 (BOM or not); a CSV saved by Excel on Windows in "ANSI" is read as Windows-1252. */
export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Comma, semicolon (French Excel) or tab, found by papaparse. */
export function readCsv(bytes: Uint8Array): ReadResult {
  const parsed = Papa.parse<string[]>(decodeCsv(bytes), { skipEmptyLines: false });
  const table = parsed.data.filter((r) => Array.isArray(r)).map((r) => r.map((c) => String(c ?? "")));
  if (table.length > MAX_SHEET_ROWS) return { ok: false, error: `Fichier trop long : ${MAX_IMPORT_ROWS} questions au plus par import.` };
  return { ok: true, table };
}

function pickSheet(workbook: ExcelJS.Workbook): ExcelJS.Worksheet | undefined {
  const sheets = workbook.worksheets;
  const key = (s: ExcelJS.Worksheet) => normalizeSearch(s.name).trim();
  return sheets.find((s) => key(s) === "questions") ?? sheets.find((s) => !key(s).startsWith("lisez")) ?? sheets[0];
}

export async function readXlsx(bytes: Uint8Array): Promise<ReadResult> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(Buffer.from(bytes) as unknown as ExcelJS.Buffer);
  } catch {
    return { ok: false, error: "Fichier Excel illisible. Enregistre-le de nouveau en .xlsx, ou en .csv." };
  }
  const sheet = pickSheet(workbook);
  if (!sheet) return { ok: false, error: "Le classeur n'a aucune feuille." };
  if (sheet.rowCount > MAX_SHEET_ROWS) return { ok: false, error: `Feuille trop longue : ${MAX_IMPORT_ROWS} questions au plus par import.` };

  const width = sheet.columnCount;
  const table: string[][] = [];
  sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    const cells: string[] = [];
    for (let c = 1; c <= width; c++) cells.push(row.getCell(c).text ?? "");
    table[rowNumber - 1] = cells;
  });
  // Rows exceljs skipped (never written) stay empty, so line numbers match the sheet
  for (let i = 0; i < table.length; i++) table[i] ??= [];
  return { ok: true, table };
}

/** By content first (a .xlsx is a zip), then by extension. */
export async function readImportFile(name: string, bytes: Uint8Array): Promise<ReadResult> {
  if (bytes.length === 0) return { ok: false, error: "Le fichier est vide." };
  if (bytes.length > MAX_IMPORT_BYTES) return { ok: false, error: "Fichier trop lourd : 2 Mo au plus." };
  const ext = extensionOf(name);
  if (isZip(bytes)) return readXlsx(bytes);
  if (ext === "xls") return { ok: false, error: "Ancien format Excel (.xls) : enregistre le fichier en .xlsx ou en .csv." };
  if (ext === "xlsx") return { ok: false, error: "Fichier Excel illisible. Enregistre-le de nouveau en .xlsx, ou en .csv." };
  if (ext === "csv" || ext === "txt" || ext === "") return readCsv(bytes);
  return { ok: false, error: "Format non pris en charge : envoie un fichier .xlsx ou .csv." };
}

// ------------------------------------------------------------
// Writing (template, export)
// ------------------------------------------------------------

const WIDTHS: Record<string, number> = { type: 8, cours: 26, cas: 6, enonce_cas: 40, enonce: 50, reponses: 10, reponse_modele: 30, explication: 40 };

function readmeRows(): string[][] {
  return [
    ["Import de questions TachyQCM"],
    [""],
    ["Une ligne par question, sous les en-têtes de la feuille « Questions ». Les colonnes peuvent être dans n'importe quel ordre."],
    [`Colonnes obligatoires : ${REQUIRED_COLUMNS.join(", ")}. Au plus ${MAX_IMPORT_ROWS} questions et 2 Mo par fichier.`],
    ["Les questions s'ajoutent à la fin de l'examen choisi sur la page d'import, et les étudiants les voient tout de suite."],
    ["Les images s'ajoutent ensuite dans l'éditeur de question."],
    [""],
    ["Colonne", "Contenu"],
    ...COLUMN_KEYS.map((k) => [COLUMN_TITLES[k], COLUMN_HELP[k]]),
  ];
}

/** "Questions" sheet (header frozen, type as a list), plus a "Lisez-moi" sheet for the template. */
export async function tableToXlsx(table: readonly (readonly string[])[], options: { readme: boolean }): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "TachyQCM";
  const sheet = workbook.addWorksheet("Questions", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = COLUMN_KEYS.map((k) => ({ key: k, width: WIDTHS[k] ?? 24 }));
  for (const row of table) sheet.addRow([...row]);
  sheet.getRow(1).font = { bold: true };
  sheet.eachRow((row, n) => {
    if (n > 1) row.alignment = { vertical: "top", wrapText: true };
  });
  const typeColumn = COLUMN_KEYS.indexOf("type") + 1;
  for (let r = 2; r <= MAX_IMPORT_ROWS + 1; r++) {
    sheet.getCell(r, typeColumn).dataValidation = { type: "list", allowBlank: true, formulae: ['"QCM,QCS,QROC"'] };
  }
  if (options.readme) {
    const readme = workbook.addWorksheet("Lisez-moi");
    readme.columns = [{ width: 18 }, { width: 100 }];
    for (const row of readmeRows()) readme.addRow(row);
    readme.getRow(1).font = { bold: true, size: 14 };
    readme.getRow(8).font = { bold: true };
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(buffer as ArrayBuffer);
}

/** Semicolons (French Excel opens them in columns), UTF-8 with BOM, formulas neutralised. */
export function tableToCsv(table: readonly (readonly string[])[]): string {
  return `﻿${Papa.unparse(table.map((r) => [...r]), { delimiter: ";", escapeFormulae: true })}`;
}

export function fileResponse(body: Uint8Array | string, fileName: string, format: "xlsx" | "csv"): Response {
  const type = format === "xlsx" ? XLSX_MIME : "text/csv; charset=utf-8";
  return new Response(typeof body === "string" ? body : new Blob([body as BlobPart], { type }), {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${fileName}.${format}"`,
      "Cache-Control": "no-store",
    },
  });
}
