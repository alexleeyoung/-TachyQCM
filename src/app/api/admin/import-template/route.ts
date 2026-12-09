import type { NextRequest } from "next/server";

import { examToTable, TEMPLATE_EXAMPLE } from "@/lib/admin/import/export";
import { exportFormatSchema } from "@/lib/validations/admin/import";
import { requirePermission } from "@/server/auth";
import { fileResponse, tableToCsv, tableToXlsx } from "@/server/admin/import-file";

/** The import template, the same for every faculty (`?format=xlsx|csv`). Admins and sub admins. */
export async function GET(request: NextRequest) {
  await requirePermission("question.importOwn");
  const format = exportFormatSchema.parse(request.nextUrl.searchParams.get("format") ?? "xlsx");
  const table = examToTable(TEMPLATE_EXAMPLE);
  const name = "modele-import-tachyqcm";
  if (format === "csv") return fileResponse(tableToCsv(table), name, "csv");
  return fileResponse(await tableToXlsx(table, { readme: true }), name, "xlsx");
}
