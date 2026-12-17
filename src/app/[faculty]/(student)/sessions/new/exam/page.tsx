import { FileX, ListChecks } from "lucide-react";
import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { ExamBuilderBodySkeleton } from "@/components/sessions/exam/ExamBuilderSkeleton";
import { ExamSessionBuilder } from "@/components/sessions/exam/ExamSessionBuilder";
import { BuilderFrame, BuilderHeader } from "@/components/sessions/new/BuilderLayout";
import { catalogIds, examStateFromParams } from "@/lib/sessions/exam-filters";
import { resolveYear } from "@/lib/years";
import { accountGone, requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { getExamProgress } from "@/server/sessions";
import { getYearExams, getYearModules } from "@/server/structure";
import type { CatalogModule } from "@/types/session";

export const generateMetadata = facultyMetadata("Session par examen");

type Props = PageProps<"/[faculty]/sessions/new/exam">;
type Input = Pick<Props, "params" | "searchParams">;

export default function ExamSessionPage({ params, searchParams }: Props) {
  return (
    <BuilderFrame>
      <Suspense fallback={<BuilderHeader variant="exam" />}>
        <Header params={params} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={<ExamBuilderBodySkeleton />}>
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
  return <BuilderHeader variant="exam" yearName={year?.name} historyYearSlug={year?.slug} />;
}

async function Builder(input: Input) {
  const { params, userId, year } = await loadYear(input);
  if (!year) return <NoActiveYearCard />;

  // Per student and never cached: not awaited, so the cards render at once and
  // the badges appear when it resolves (streamed to the client)
  const progress = getExamProgress(userId, year.id);
  // Both cached per year and shared by every student (structureTag)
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
          <FacultyLink href={`/sessions/new/qcm?year=${yearSlug}`}>
            <ListChecks aria-hidden="true" />
            Session par QCM
          </FacultyLink>
        </Button>
      </EmptyContent>
    </Empty>
  );
}
