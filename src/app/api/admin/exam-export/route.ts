import type { NextRequest } from "next/server";

import { examToTable, exportFileName } from "@/lib/admin/import/export";
import { exportFormatSchema } from "@/lib/validations/admin/import";
import { getStaffFacultyIds, requirePermission } from "@/server/auth";
import { getExamExport } from "@/server/admin/import";
import { fileResponse, tableToCsv, tableToXlsx } from "@/server/admin/import-file";
import { findAdminFaculty } from "@/server/admin/resolve-faculty";
import { assertStaffFaculty } from "@/server/staff-faculties";

/**
 * An exam of a faculty as the import file (decision I6), answers included: admins, and sub
 * admins in their assigned faculties (workspace part 4, read-only template with real courses).
 * `?faculty=<slug>&exam=<id>&format=xlsx|csv`.
 */
export async function GET(request: NextRequest) {
  const user = await requirePermission("question.importOwn");
  const params = request.nextUrl.searchParams;
  const format = exportFormatSchema.parse(params.get("format") ?? "xlsx");
  const notFound = new Response("Introuvable dans cette faculté.", { status: 404 });
  let facultyId: string;
  try {
    const faculty = await findAdminFaculty(params.get("faculty") ?? "");
    await assertStaffFaculty(user, faculty.id, (u) => getStaffFacultyIds(u.id, u.role));
    facultyId = faculty.id;
  } catch {
    return notFound;
  }
  const exported = await getExamExport(facultyId, params.get("exam") ?? "");
  if (!exported) return notFound;
  const table = examToTable(exported.items);
  const name = exportFileName(exported.label);
  if (format === "csv") return fileResponse(tableToCsv(table), name, "csv");
  return fileResponse(await tableToXlsx(table, { readme: false }), name, "xlsx");
}
