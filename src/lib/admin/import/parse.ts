// From a table of cells (read from a CSV or an Excel sheet) to the rows of the import.

import { COLUMN_KEYS, mapHeaders, type ColumnKey, type HeaderReport } from "@/lib/admin/import/columns";

export const MAX_IMPORT_ROWS = 500;
export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;
/** Longest cell kept (the checks then apply the editor's limits). */
export const MAX_CELL_LENGTH = 10_000;

export type RowCells = Record<ColumnKey, string>;

export interface RawRow {
  /** Row number in the spreadsheet (the header is row 1 when it is the first line). */
  line: number;
  cells: RowCells;
}

export type ParseResult =
  | { ok: true; header: HeaderReport; rows: RawRow[] }
  | { ok: false; error: string; header?: HeaderReport };

export function emptyCells(): RowCells {
  return Object.fromEntries(COLUMN_KEYS.map((k) => [k, ""])) as RowCells;
}

/**
 * A cell as text: line breaks unified, spaces at both ends trimmed. The `'` that the export
 * (and Excel) put before a text starting with = + - @ is removed.
 */
export function cleanCell(value: string): string {
  const text = value.replace(/\r\n?/g, "\n").trim();
  const unescaped = /^'[=+\-@]/.test(text) ? text.slice(1) : text;
  return unescaped.slice(0, MAX_CELL_LENGTH);
}

function isBlank(cells: readonly string[]): boolean {
  return cells.every((c) => c.trim() === "");
}

/**
 * The first non-empty line is the header; then one question per non-empty line.
 * Refused when a required column is missing, there is no question, or more than 500.
 */
export function parseRows(table: readonly (readonly string[])[]): ParseResult {
  const headerIndex = table.findIndex((r) => !isBlank(r));
  if (headerIndex === -1) return { ok: false, error: "Le fichier est vide." };
  const header = mapHeaders(table[headerIndex]);
  if (header.missing.length > 0) {
    return { ok: false, header, error: `Colonnes obligatoires absentes : ${header.missing.join(", ")}. Pars du modèle à télécharger.` };
  }

  const rows: RawRow[] = [];
  for (let i = headerIndex + 1; i < table.length; i++) {
    const line = table[i];
    if (isBlank(line)) continue;
    const cells = emptyCells();
    for (const key of COLUMN_KEYS) {
      const index = header.indexes[key];
      if (index !== undefined) cells[key] = cleanCell(line[index] ?? "");
    }
    if (Object.values(cells).every((c) => c === "")) continue; // only ignored columns filled
    rows.push({ line: i + 1, cells });
  }
  if (rows.length === 0) return { ok: false, header, error: "Aucune question dans le fichier : une ligne par question sous les en-têtes." };
  if (rows.length > MAX_IMPORT_ROWS) {
    return { ok: false, header, error: `${rows.length} lignes : ${MAX_IMPORT_ROWS} au plus par import. Coupe le fichier en plusieurs.` };
  }
  return { ok: true, header, rows };
}
