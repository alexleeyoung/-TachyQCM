import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { BuilderBodySkeleton, BuilderFrame, BuilderHeader } from "@/components/sessions/new/BuilderLayout";
import { QcmSessionBuilder } from "@/components/sessions/new/QcmSessionBuilder";
import { filtersFromParams } from "@/lib/sessions/url";
import { resolveYear } from "@/lib/years";
import { accountGone, requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { getBuilderData } from "@/server/sessions";

export const generateMetadata = facultyMetadata("Session par QCM");

type Props = PageProps<"/[faculty]/sessions/new/qcm">;
type Input = Pick<Props, "params" | "searchParams">;

export default function QcmSessionPage({ params, searchParams }: Props) {
  return (
    <BuilderFrame>
      <Suspense fallback={<BuilderHeader />}>
        <Header params={params} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<BuilderBodySkeleton />}>
        <Builder params={params} searchParams={searchParams} />
      </Suspense>
    </BuilderFrame>
  );
}

// The URL is only a request: the year is validated against the accessible ones
// (getShellData is cached per request, shared with the layout). The faculty and the
// user are resolved together.
async function loadYear(input: Input) {
  const [faculty, params, user] = await Promise.all([
    input.params.then((p) => resolveFaculty(p.faculty)),
    input.searchParams,
    requireUser(),
  ]);
  const shell = (await getShellData(user.id, faculty.id)) ?? accountGone();
  const slug = typeof params.year === "string" ? params.year : undefined;
  return { params, userId: user.id, year: resolveYear(shell.years, slug) ?? null };
}

async function Header(input: Input) {
  const { year } = await loadYear(input);
  return <BuilderHeader yearName={year?.name} historyYearSlug={year?.slug} />;
}

async function Builder(input: Input) {
  const { params, userId, year } = await loadYear(input);
  if (!year) return <NoActiveYearCard />;

  const data = await getBuilderData(userId, year);
  const yearCourseIds = new Set(data.modules.flatMap((m) => m.courses.map((c) => c.id)));
  // A new year (top-bar switcher) remounts the builder with a fresh state
  return <QcmSessionBuilder key={year.id} data={data} initialFilters={filtersFromParams(params, yearCourseIds)} />;
}
