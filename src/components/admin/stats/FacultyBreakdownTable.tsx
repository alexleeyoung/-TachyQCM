import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { STAT_RANGE_TEXT, formatStat, launchPriceNote } from "@/lib/admin/stats";
import { adminFacultyPath } from "@/lib/faculty/paths";
import type { FacultyBreakdownRow, StatRange } from "@/types/admin-stats";

const price = formatStat("price");
const count = formatStat("count");

/** One row per faculty, biggest revenue first; "Bientôt" faculties show who waits for them. */
export function FacultyBreakdownTable({ rows, range }: { rows: FacultyBreakdownRow[]; range: StatRange }) {
  return (
    <Card className="gap-3 px-0 py-4">
      <div className="grid gap-0.5 px-4 sm:px-5">
        <h3 className="font-semibold">Par faculté</h3>
        <p className="text-xs text-muted-foreground">Revenus et réponses : {STAT_RANGE_TEXT[range]}. Abonnés : aujourd&apos;hui.</p>
      </div>

      {/* Desktop: a table; phones: one card per faculty */}
      <div className="hidden md:block">
        <table className="w-full text-sm">
          <caption className="sr-only">Chiffres par faculté</caption>
          <thead>
            <tr className="border-y bg-muted/40 text-left text-xs text-muted-foreground">
              <th scope="col" className="px-5 py-2 font-medium">Faculté</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Abonnés actifs</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Revenus</th>
              <th scope="col" className="px-5 py-2 text-right font-medium">Réponses</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => (
              <tr key={row.id} className="hover:bg-muted/30">
                <th scope="row" className="px-5 py-2.5 text-left font-normal">
                  <FacultyName row={row} />
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">{count(row.activeSubscribers)}</td>
                <td className="px-3 py-2.5 text-right font-medium tabular-nums">{price(row.revenue)}</td>
                <td className="px-5 py-2.5 text-right tabular-nums">{count(row.answers)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="grid divide-y border-y md:hidden">
        {rows.map((row) => (
          <li key={row.id} className="grid gap-1.5 px-4 py-3 text-sm">
            <FacultyName row={row} />
            <dl className="grid grid-cols-3 gap-2 text-xs">
              <Figure label="Abonnés" value={count(row.activeSubscribers)} />
              <Figure label="Revenus" value={price(row.revenue)} />
              <Figure label="Réponses" value={count(row.answers)} />
            </dl>
          </li>
        ))}
      </ul>

      <p className="px-4 text-xs text-muted-foreground sm:px-5">
        Un étudiant abonné dans plusieurs facultés compte dans chacune : les lignes peuvent dépasser le total des abonnés actifs.
      </p>
    </Card>
  );
}

function FacultyName({ row }: { row: FacultyBreakdownRow }) {
  return (
    <span className="grid gap-0.5" data-faculty-color={row.color}>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="size-2.5 shrink-0 rounded-full bg-faculty" aria-hidden="true" />
        <Link href={adminFacultyPath(row.slug)} className="font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {row.name}
        </Link>
        {!row.isActive && <Badge variant="secondary">Masquée</Badge>}
        {row.openLevels === 0 && <Badge variant="outline">Bientôt</Badge>}
      </span>
      {row.interested !== null && (
        <span className="text-xs text-muted-foreground">
          {row.interested === 0 ? "Personne n'attend encore son ouverture" : `${row.interested} ${row.interested > 1 ? "personnes intéressées" : "personne intéressée"} par son ouverture`}
        </span>
      )}
      {row.launchPriceEndsAt && <span className="text-xs text-muted-foreground">{launchPriceNote(row.launchPriceEndsAt)}</span>}
    </span>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
