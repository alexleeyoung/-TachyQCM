// Download links of the import (route handlers under /api/admin, admins only).

export type DownloadFormat = "xlsx" | "csv";

export function templateHref(format: DownloadFormat): string {
  return `/api/admin/import-template?format=${format}`;
}

/** An exam of this faculty as the import file (decision I6). */
export function examExportHref(facultySlug: string, examId: string, format: DownloadFormat): string {
  return `/api/admin/exam-export?faculty=${encodeURIComponent(facultySlug)}&exam=${encodeURIComponent(examId)}&format=${format}`;
}
