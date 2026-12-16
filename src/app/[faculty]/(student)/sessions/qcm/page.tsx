import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { HistorySkeleton } from "@/components/sessions/history/HistorySkeleton";
import { SessionHistoryView } from "@/components/sessions/history/SessionHistoryView";
import { resolveYear } from "@/lib/years";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { accountGone, requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { getQcmHistory } from "@/server/session-history";

export const generateMetadata = facultyMetadata("Anciennes sessions");

type Props = PageProps<"/[faculty]/sessions/qcm">;

export default function QcmHistoryPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-4xl min-w-0 gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Anciennes sessions</h1>
        <p className="text-sm text-muted-foreground">Tes sessions par questions : reprends-les, revois-les ou retrouve-les par module.</p>
      </header>
      <Suspense fallback={<HistorySkeleton />}>
        <HistoryContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// The URL is only a request: the year is validated against the accessible ones, the filters
// against the student's sessions (shell and access are cached per request, shared with the layout).
async function loadPage({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [faculty, query, user] = await Promise.all([params.then((p) => resolveFaculty(p.faculty)), searchParams, requireUser()]);
  const [shell, accessibleYearIds] = await Promise.all([
    getShellData(user.id, faculty.id).then((s) => s ?? accountGone()),
    getAccessibleFacultyYearIds(user.id, faculty.id),
  ]);
  const year = resolveYear(shell.years, typeof query.year === "string" ? query.year : undefined) ?? null;
  const history = await getQcmHistory(user.id, faculty.id, year?.id ?? null, accessibleYearIds, query);
  return { year, ...history, now: Date.now() };
}

async function HistoryContent(input: Pick<Props, "params" | "searchParams">) {
  const { year, page, state, relax, now } = await loadPage(input);
  return (
    <>
      {!year && <NoActiveYearCard />}
      {(year || page.totalAll > 0) && (
        // A new year remounts the view (search box and optimistic state start fresh)
        <SessionHistoryView key={year?.id ?? "none"} data={page} state={state} relax={relax} yearSlug={year?.slug ?? null} now={now} />
      )}
    </>
  );
}
