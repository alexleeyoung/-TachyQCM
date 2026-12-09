import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { reportsPath } from "@/lib/admin/reports";
import { percent } from "@/lib/admin/stats";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { cn } from "@/lib/utils";
import type { ContentHealthRow } from "@/types/admin-stats";

interface Cell {
  key: string;
  label: string;
  /** What the number reads as, for the link's accessible name. */
  text: string;
  value: string;
  href: string;
  /** Something to fix (drafts, gaps, reports): the number is emphasised when not 0. */
  warn: boolean;
}

function cellsOf(slug: string, row: ContentHealthRow): Cell[] {
  const bank = (params: Record<string, string>) => adminFacultyPath(slug, `/questions?${new URLSearchParams({ level: row.facultyYearId, ...params })}`);
  const noExplanation = percent(row.withoutExplanation, row.published);
  const coverage = percent(row.coverage.filled, row.coverage.total);
  return [
    { key: "published", label: "Publiées", text: "questions publiées", value: String(row.published), href: bank({ status: "published" }), warn: false },
    { key: "drafts", label: "Brouillons", text: "brouillons", value: String(row.drafts), href: bank({ status: "draft" }), warn: row.drafts > 0 },
    {
      key: "explanation",
      label: "Sans explication",
      text: `des questions publiées sans explication (${row.withoutExplanation})`,
      value: `${noExplanation} %`,
      href: bank({ status: "published", flag: "noExplanation" }),
      warn: row.withoutExplanation > 0,
    },
    {
      key: "empty",
      label: "Examens vides",
      text: "examens sans question",
      value: String(row.emptyExams),
      href: adminFacultyPath(slug, `/exams?${new URLSearchParams({ studyYear: row.facultyYearId, content: "empty" })}`),
      warn: row.emptyExams > 0,
    },
    { key: "reports", label: "Signalements", text: "signalements ouverts", value: String(row.openReports), href: reportsPath(slug, { level: row.facultyYearId }), warn: row.openReports > 0 },
    {
      key: "coverage",
      label: "Couverture",
      text: `de la grille années × périodes couverte (${row.coverage.filled} examens sur ${row.coverage.total} cases)`,
      value: `${coverage} %`,
      href: adminFacultyPath(slug, "/exams?view=coverage"),
      warn: false,
    },
  ];
}

/** Per level of the faculty: what is published, what waits, what is missing; each number opens the filtered page. */
export function ContentHealthTable({ slug, rows }: { slug: string; rows: ContentHealthRow[] }) {
  if (rows.length === 0) {
    return <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Aucun niveau ouvert dans cette faculté.</p>;
  }
  const headers = cellsOf(slug, rows[0]).map((c) => c.label);

  return (
    <Card className="gap-3 px-0 py-4">
      <p className="px-4 text-xs text-muted-foreground sm:px-5">
        Couverture : examens saisis sur la grille années × périodes de chaque module (vue Couverture des examens).
      </p>

      <div className="hidden md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">Santé du contenu par niveau</caption>
          <thead>
            <tr className="border-y bg-muted/40 text-xs text-muted-foreground">
              <th scope="col" className="px-5 py-2 text-left font-medium">Niveau</th>
              {headers.map((h) => (
                <th key={h} scope="col" className="px-3 py-2 text-right font-medium last:pr-5">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.facultyYearId} className="hover:bg-muted/30">
                <th scope="row" className="px-5 py-2.5 text-left font-medium">
                  <LevelName row={row} />
                </th>
                {cellsOf(slug, row).map((c) => (
                  <td key={c.key} className="px-3 py-2.5 text-right last:pr-5">
                    <CellLink cell={c} level={row.label} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid divide-y border-y md:hidden">
        {rows.map((row) => (
          <li key={row.facultyYearId} className="grid gap-2 px-4 py-3 text-sm">
            <LevelName row={row} />
            <dl className="grid grid-cols-3 gap-x-2 gap-y-2 text-xs">
              {cellsOf(slug, row).map((c) => (
                <div key={c.key} className="grid">
                  <dt className="text-muted-foreground">{c.label}</dt>
                  <dd>
                    <CellLink cell={c} level={row.label} />
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function LevelName({ row }: { row: ContentHealthRow }) {
  return (
    <span className="flex items-center gap-1.5 font-medium">
      {row.label}
      {row.hidden && <Badge variant="secondary">Masquée</Badge>}
    </span>
  );
}

function CellLink({ cell, level }: { cell: Cell; level: string }) {
  return (
    <Link
      href={cell.href}
      aria-label={`${level} : ${cell.value} ${cell.text}`}
      className={cn(
        "rounded tabular-nums hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        cell.warn ? "font-semibold text-foreground" : "text-muted-foreground",
      )}
    >
      {cell.value}
    </Link>
  );
}
