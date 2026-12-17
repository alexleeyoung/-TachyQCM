import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { ModuleStatsList } from "@/components/statistics/ModuleStatsList";
import { PriorityCourses } from "@/components/statistics/PriorityCourses";
import { RegularityCard } from "@/components/statistics/RegularityCard";
import { StatisticsEmpty } from "@/components/statistics/StatisticsEmpty";
import { StatisticsSkeleton } from "@/components/statistics/StatisticsSkeleton";
import { StatisticsTiles } from "@/components/statistics/StatisticsTiles";
import { resolveYear } from "@/lib/years";
import { accountGone, requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { getStatistics } from "@/server/statistics";

export const generateMetadata = facultyMetadata("Statistiques");

type Props = PageProps<"/[faculty]/statistics">;

export default function StatisticsPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-4xl min-w-0 gap-6">
      <Suspense
        fallback={
          <>
            <StatisticsHeader />
            <StatisticsSkeleton />
          </>
        }
      >
        <StatisticsContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function StatisticsHeader({ eyebrow }: { eyebrow?: string }) {
  return (
    <header className="grid gap-1">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="text-2xl font-semibold tracking-tight">Statistiques</h1>
      <p className="text-sm text-muted-foreground">Où tu en es, et ce qu&apos;il faut retravailler en premier.</p>
    </header>
  );
}

// The URL is only a request: the year is validated against the accessible ones (getShellData is
// cached per request, shared with the layout).
async function StatisticsContent({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [faculty, query, user] = await Promise.all([params.then((p) => resolveFaculty(p.faculty)), searchParams, requireUser()]);
  const shell = (await getShellData(user.id, faculty.id)) ?? accountGone();
  const year = resolveYear(shell.years, typeof query.year === "string" ? query.year : undefined);
  if (!year) return <NoActiveYearCard />;

  const { summary, modules, activity } = await getStatistics(user.id, year.id);
  return (
    <>
      <StatisticsHeader eyebrow={`${year.name} · ${faculty.name}`} />
      {summary.answered === 0 ? (
        <StatisticsEmpty yearName={year.name} yearSlug={year.slug} />
      ) : (
        <>
          <StatisticsTiles summary={summary} yearSlug={year.slug} />
          <PriorityCourses courses={modules.priority} yearSlug={year.slug} />
          <ModuleStatsList stats={modules} yearSlug={year.slug} />
          <RegularityCard activity={activity} yearSlug={year.slug} />
        </>
      )}
    </>
  );
}
