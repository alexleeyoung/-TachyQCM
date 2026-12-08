import type { NextRequest } from "next/server";

import { codesFileName, codesToTable, labelFromSegment } from "@/lib/admin/codes";
import { facultyPath } from "@/lib/faculty/paths";
import { siteBase } from "@/lib/site";
import { getStaffFacultyIds, requirePermission } from "@/server/auth";
import { getBatchExport } from "@/server/admin/codes";
import { fileResponse, tableToCsv } from "@/server/admin/import-file";
import { findAdminFaculty } from "@/server/admin/resolve-faculty";
import { assertStaffFaculty } from "@/server/staff-faculties";

/**
 * A batch's codes as CSV (code, "3A · Oran", deadline, status, student link) for spreadsheets
 * and sellers. Admins only; `?faculty=<slug>`, and the batch must belong to that faculty.
 */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/admin/codes/[batch]/export">) {
  const user = await requirePermission("codes.generate");
  const notFound = new Response("Introuvable dans cette faculté.", { status: 404 });
  let faculty: { id: string; slug: string };
  try {
    faculty = await findAdminFaculty(request.nextUrl.searchParams.get("faculty") ?? "");
    await assertStaffFaculty(user, faculty.id, (u) => getStaffFacultyIds(u.id, u.role));
  } catch {
    return notFound;
  }
  const label = labelFromSegment((await ctx.params).batch);
  const exported = await getBatchExport(faculty.id, label);
  if (!exported) return notFound;
  const link = `${siteBase()}${facultyPath(faculty.slug, "/subscription")}#code`;
  return fileResponse(tableToCsv(codesToTable(exported.codes, link)), codesFileName(label), "csv");
}
