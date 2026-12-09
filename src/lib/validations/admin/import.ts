import { z } from "zod";

import { COLUMN_KEYS, type ColumnKey } from "@/lib/admin/import/columns";
import { MAX_CELL_LENGTH, MAX_IMPORT_ROWS } from "@/lib/admin/import/parse";

const id = z.string().trim().min(1).max(40);

const cell = z.string().max(MAX_CELL_LENGTH);
const cellsSchema = z.object(Object.fromEntries(COLUMN_KEYS.map((k) => [k, cell])) as Record<ColumnKey, typeof cell>);

/** A row as the preview sends it back (cells possibly fixed by the admin). */
const rowSchema = z.object({
  line: z.number().int().min(1).max(1_000_000),
  cells: cellsSchema,
  excluded: z.boolean().optional(),
});

const rowsSchema = z.array(rowSchema).min(1).max(MAX_IMPORT_ROWS, `${MAX_IMPORT_ROWS} lignes au plus par import.`);

export const IMPORT_FILE_NAME_MAX = 200;

export const checkImportSchema = z.object({ examId: id, rows: rowsSchema });

export const commitImportSchema = z.object({
  examId: id,
  fileName: z.string().trim().min(1).max(IMPORT_FILE_NAME_MAX),
  /** The included rows only. */
  rows: rowsSchema,
  skipped: z.number().int().min(0).max(MAX_IMPORT_ROWS),
  publish: z.boolean(),
  /** Sub admin drafts straight into the review queue ("Prête à relire", workspace part 2). */
  sendToReview: z.boolean().default(false),
});

export const undoImportSchema = z.object({ id });

/** Template / export download format. */
export const exportFormatSchema = z.enum(["xlsx", "csv"]).catch("xlsx");
