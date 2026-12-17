import { Dumbbell, ExternalLink, Lock } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { AttemptsCard } from "@/components/sessions/history/stats/AttemptsCard";
import { BreakdownBars } from "@/components/sessions/history/stats/BreakdownBars";
import { ConfidenceCard } from "@/components/sessions/history/stats/ConfidenceCard";
import { ReviewQuestionsList } from "@/components/sessions/history/stats/ReviewQuestionsList";
import { StatsHeader } from "@/components/sessions/history/stats/StatsHeader";
import { StatsTiles } from "@/components/sessions/history/stats/StatsTiles";
import { Button } from "@/components/ui/button";
import { examCatalogHref } from "@/lib/sessions/history";
import type { BreakdownItem, SessionStats, StatsKind } from "@/types/session-history";

const TYPE_FILL: Record<StatsKind, string> = {
  QCM: "fill-qcm",
  QCS: "fill-qcs",
  QROC: "fill-qroc",
  CAS_CLINIQUE: "fill-cas-clinique",
};

/** Statistics of one past session (QCM or exam): header, tiles, breakdowns, questions to review, attempts. */
export function SessionStatsPage({ stats }: { stats: SessionStats }) {
  const { session, scoreVisible, totals, breakdowns, confidence, review, attempts, progress, yearSlug } = stats;
  const locked = session.status === "locked";
  const practice = (item: BreakdownItem) =>
    locked ? null : (
      <Button asChild variant="ghost" size="sm" className="h-8 rounded-lg px-2 text-xs">
        <FacultyLink href={`/sessions/new/qcm?year=${yearSlug}&course=${item.key}`} aria-label={`S'entraîner sur ${item.label}`}>
          <Dumbbell aria-hidden="true" /> <span className="max-sm:sr-only">S&apos;entraîner</span>
        </FacultyLink>
      </Button>
    );
  const inCatalog = (item: BreakdownItem) =>
    locked ? null : (
      <Button asChild variant="ghost" size="sm" className="h-8 rounded-lg px-2 text-xs">
        <FacultyLink href={examCatalogHref(item.key, yearSlug)} aria-label={`Voir ${item.label} dans le catalogue des examens`}>
          <ExternalLink aria-hidden="true" /> <span className="max-sm:sr-only">Voir dans le catalogue</span>
        </FacultyLink>
      </Button>
    );

  return (
    <div className="grid min-w-0 gap-5">
      <StatsHeader session={session} yearSlug={yearSlug} />
      {locked && (
        <p className="flex items-center gap-2 rounded-xl border border-dashed px-3 py-2 text-sm text-muted-foreground">
          <Lock className="size-4 shrink-0" aria-hidden="true" /> Année verrouillée : tu peux lire ces statistiques, renouvelle ton abonnement pour reprendre la session.
        </p>
      )}
      <StatsTiles session={session} totals={totals} scoreVisible={scoreVisible} />

      <BreakdownBars title="Par examen" items={breakdowns.exams} scoreVisible={scoreVisible} order="session" actionOf={inCatalog} />
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <BreakdownBars title="Par module" items={breakdowns.modules} scoreVisible={scoreVisible} />
        <BreakdownBars title="Par cours" items={breakdowns.courses} scoreVisible={scoreVisible} detail="answered" actionOf={practice} />
        <BreakdownBars title="Par type" items={breakdowns.types} scoreVisible={scoreVisible} fillOf={(item) => TYPE_FILL[item.key as StatsKind]} />
        <BreakdownBars title="Par année d'examen" items={breakdowns.years} scoreVisible={scoreVisible} />
      </div>
      {confidence && <ConfidenceCard summary={confidence} />}

      <ReviewQuestionsList session={session} rows={review} scoreVisible={scoreVisible} />
      {attempts.length >= 2 && <AttemptsCard attempts={attempts} progress={progress} mode={session.mode} />}
    </div>
  );
}
