import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { ChartCard } from "@/components/admin/stats/ChartCard";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { USERS_PATH } from "@/lib/admin/users";
import { EXPIRATION_DAYS } from "@/lib/admin/stats";
import { plural } from "@/lib/format";
import type { ExpirationRow } from "@/types/admin-stats";

/** The users list filtered on one faculty and level (Part 11). */
function usersHref(row: ExpirationRow): string {
  return `${USERS_PATH}?${new URLSearchParams({ faculty: row.facultyId, level: row.studyYearId }).toString()}`;
}

/** Periods ending in the next 30 days with no renewal yet, per faculty year: the renewal lever. */
export function ExpirationsCard({ rows }: { rows: ExpirationRow[] }) {
  const total = rows.reduce((sum, r) => sum + r.count, 0);

  return (
    <ChartCard title="Expirations à venir" subtitle={`Abonnements qui finissent dans les ${EXPIRATION_DAYS} jours, sans renouvellement.`}>
      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Aucun abonnement ne se termine dans les {EXPIRATION_DAYS} jours.</p>
      ) : (
        <>
          <p className="text-sm">
            <span className="text-2xl font-semibold">{total}</span> <span className="text-muted-foreground">{total > 1 ? "étudiants à relancer" : "étudiant à relancer"}</span>
          </p>
          <ul className="grid divide-y">
            {rows.map((row) => (
              <li key={row.facultyYearId} data-faculty-color={row.facultyColor} className="flex items-center gap-3 py-2 text-sm">
                <span className="size-2.5 shrink-0 rounded-full bg-faculty" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate font-medium">{row.label}</span>
                <span className="tabular-nums text-muted-foreground">{plural(row.count, "étudiant")}</span>
                <Link
                  href={usersHref(row)}
                  className="inline-flex items-center gap-1 rounded font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  aria-label={`Voir les étudiants de ${row.label}`}
                >
                  Voir
                  <LinkPendingIcon className="size-3.5">
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                  </LinkPendingIcon>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </ChartCard>
  );
}
