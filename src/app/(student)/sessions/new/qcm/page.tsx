import type { Metadata } from "next";
import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { BuilderBodySkeleton, BuilderFrame, BuilderHeader } from "@/components/sessions/new/BuilderLayout";
import { QcmSessionBuilder } from "@/components/sessions/new/QcmSessionBuilder";
import { filtersFromParams } from "@/lib/sessions/url";
import { resolveYear } from "@/lib/years";
import { requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { getDefaultFaculty } from "@/server/faculties";
import { getBuilderData } from "@/server/sessions";

export const metadata: Metadata = { title: "Session par QCM · TachyQCM" };

type SearchParams = PageProps<"/sessions/new/qcm">["searchParams"];

export default function QcmSessionPage({ searchParams }: PageProps<"/sessions/new/qcm">) {
  return (
    <BuilderFrame>
      <Suspense fallback={<BuilderHeader />}>
        <Header searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<BuilderBodySkeleton />}>
        <Builder searchParams={searchParams} />
      </Suspense>
    </BuilderFrame>
  );
}

// The URL is only a request: the year is validated against the accessible ones
// (getShellData is cached per request, shared with the layout).
async function loadYear(searchParams: SearchParams) {
  // TODO(faculty-2): the faculty comes from the URL
  const [params, user, faculty] = await Promise.all([searchParams, requireUser(), getDefaultFaculty()]);
  const shell = await getShellData(user.id, faculty.id);
  const slug = typeof params.year === "string" ? params.year : undefined;
  return { params, userId: user.id, year: resolveYear(shell.years, slug) ?? null };
}

async function Header({ searchParams }: { searchParams: SearchParams }) {
  const { year } = await loadYear(searchParams);
  return <BuilderHeader yearName={year?.name} />;
}

async function Builder({ searchParams }: { searchParams: SearchParams }) {
  const { params, userId, year } = await loadYear(searchParams);
  if (!year) return <NoActiveYearCard />;

  const data = await getBuilderData(userId, year);
  const yearCourseIds = new Set(data.modules.flatMap((m) => m.courses.map((c) => c.id)));
  // A new year (top-bar switcher) remounts the builder with a fresh state
  return <QcmSessionBuilder key={year.id} data={data} initialFilters={filtersFromParams(params, yearCourseIds)} />;
}
