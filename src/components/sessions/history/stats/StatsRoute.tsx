import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense, cache } from "react";

import { SessionStatsPage } from "@/components/sessions/history/stats/SessionStatsPage";
import { StatsSkeleton } from "@/components/sessions/history/stats/StatsSkeleton";
import { facultyPath } from "@/lib/faculty/paths";
import { historyPath } from "@/lib/sessions/history";
import { getSessionUser, requireUser } from "@/server/auth";
import { pageTitle } from "@/server/faculty-metadata";
import { getFacultyBySlug } from "@/server/faculties";
import { getSessionStats } from "@/server/session-history";
import type { HistoryMode } from "@/types/session-history";

type StatsParams = Promise<{ faculty: string; id: string }>;

// One load per request, shared by the title and the page
const loadStats = cache(getSessionStats);

/** "Statistiques · Cardio – révision · TachyQCM"; noindex like every student page. */
export async function statsMetadata(mode: HistoryMode, params: StatsParams): Promise<Metadata> {
  const [{ faculty, id }, user] = await Promise.all([params, getSessionUser()]);
  const load = user ? await loadStats(user.id, faculty, id, mode) : null;
  const name = load?.status === "ok" ? load.stats.session.name : null;
  const facultyName = name ? undefined : (await getFacultyBySlug(faculty))?.name;
  return {
    title: name ? `Statistiques · ${name} · TachyQCM` : pageTitle("Statistiques", facultyName),
    robots: { index: false, follow: false },
  };
}

/** Statistics page of a past session of `mode` (sessions/qcm/[id] and sessions/exam/[id]). */
export function StatsRoute({ mode, params }: { mode: HistoryMode; params: StatsParams }) {
  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 gap-6">
      <Suspense fallback={<StatsSkeleton />}>
        <StatsContent mode={mode} params={params} />
      </Suspense>
    </div>
  );
}

async function StatsContent({ mode, params }: { mode: HistoryMode; params: StatsParams }) {
  const [{ faculty, id }, user] = await Promise.all([params, requireUser()]);
  const load = await loadStats(user.id, faculty, id, mode);
  if (load.status === "not-found") notFound();
  // A session belongs to one faculty and one mode: its own URL
  if (load.status === "moved") redirect(facultyPath(load.facultySlug, `${historyPath(load.mode)}/${id}`));
  return <SessionStatsPage stats={load.stats} />;
}
