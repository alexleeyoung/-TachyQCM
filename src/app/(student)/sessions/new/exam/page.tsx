import type { Metadata } from "next";
import Link from "next/link";
import { FileX, ListChecks } from "lucide-react";
import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ExamBuilderBodySkeleton } from "@/components/sessions/exam/ExamBuilderSkeleton";
import { ExamSessionBuilder } from "@/components/sessions/exam/ExamSessionBuilder";
import { BuilderFrame, BuilderHeader } from "@/components/sessions/new/BuilderLayout";
import { catalogIds, examStateFromParams } from "@/lib/sessions/exam-filters";
import { resolveYear } from "@/lib/years";
import { requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { getDefaultFaculty } from "@/server/faculties";
import { getExamProgress } from "@/server/sessions";
import { getYearExams, getYearModules } from "@/server/structure";
import type { CatalogModule } from "@/types/session";

export const metadata: Metadata = { title: "Session par examen · TachyQCM" };

type SearchParams = PageProps<"/sessions/new/exam">["searchParams"];

export default function ExamSessionPage({ searchParams }: PageProps<"/sessions/new/exam">) {
  return (
    <BuilderFrame>
      <Suspense fallback={<BuilderHeader variant="exam" />}>
        <Header searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<ExamBuilderBodySkeleton />}>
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
  return <BuilderHeader variant="exam" yearName={year?.name} />;
}

async function Builder({ searchParams }: { searchParams: SearchParams }) {
  const { params, userId, year } = await loadYear(searchParams);
  if (!year) return <NoActiveYearCard />;

  // Per student and never cached: not awaited, so the cards render at once and
  // the badges appear when it resolves (streamed to the client)
  const progress = getExamProgress(userId, year.id);
  // Both cached per year and shared by every student (STRUCTURE_CACHE_TAG)
  const [yearModules, exams] = await Promise.all([getYearModules(year.id), getYearExams(year.id)]);
  if (exams.length === 0) return <NoExams yearSlug={year.slug} />;

  const withExams = new Set(exams.map((e) => e.moduleId));
  const modules: CatalogModule[] = yearModules.flatMap((m, index) =>
    withExams.has(m.id) ? [{ id: m.id, name: m.name, index, courses: m.courses.map((c) => ({ id: c.id, name: c.name })) }] : [],
  );

  // The URL is only a request: ids and values outside this year's catalog are dropped
  const initial = examStateFromParams(params, catalogIds(exams));

  // A new year (top-bar switcher) remounts the builder with a fresh state
  return (
    <ExamSessionBuilder
      key={year.id}
      yearId={year.id}
      yearSlug={year.slug}
      modules={modules}
      exams={exams}
      initial={initial}
      progress={progress}
      now={new Date().toISOString()}
    />
  );
}

function NoExams({ yearSlug }: { yearSlug: string }) {
  return (
    <Empty className="border border-dashed py-12">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FileX />
        </EmptyMedia>
        <EmptyTitle>Aucun examen disponible pour cette année pour l&apos;instant</EmptyTitle>
        <EmptyDescription>Les examens apparaîtront ici dès que leurs questions seront publiées.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button asChild className="rounded-xl">
          <Link href={`/sessions/new/qcm?year=${yearSlug}`}>
            <ListChecks aria-hidden="true" />
            Session par QCM
          </Link>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
