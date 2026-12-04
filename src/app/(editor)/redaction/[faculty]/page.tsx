import { Suspense } from "react";
import type { Metadata } from "next";
import { CircleCheck, FilePenLine, FilePlus2, Flag, NotebookPen } from "lucide-react";

import { Card, CardContent } from "@/components/ui/card";
import { CountCard, SoonBadge, SoonShortcut, WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { periodLabel } from "@/lib/sessions/exams";
import { requireFacultyAccess } from "@/server/auth";
import { getFacultyBySlug } from "@/server/faculties";
import { getEditorHomeData, getStaffUser, type EditorLastExam } from "@/server/staff";

// The layout's title template only reaches child segments, not this page: the faculty is added here
export async function generateMetadata({ params }: PageProps<"/redaction/[faculty]">): Promise<Metadata> {
  const faculty = await getFacultyBySlug((await params).faculty);
  return { title: faculty ? `Accueil · ${faculty.name}` : "Accueil" };
}

export default function EditorFacultyHomePage({ params }: PageProps<"/redaction/[faculty]">) {
  return (
    <Suspense fallback={<WorkHomeSkeleton />}>
      <EditorHome params={params} />
    </Suspense>
  );
}

/** The workspace home of one faculty: the staff member's own questions there. */
async function EditorHome({ params }: { params: Promise<{ faculty: string }> }) {
  const { user: session, faculty } = await requireFacultyAccess("editor.access", (await params).faculty);
  const [user, data] = await Promise.all([getStaffUser(session.id), getEditorHomeData(session.id, faculty.id)]);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <WorkHomeHeader eyebrow={`Gestion des questions · ${faculty.name}`} firstName={user.firstName} subtitle="Tes questions de cette faculté en un coup d'œil." />

      <WorkSection title="Mes questions">
        <div className="grid gap-4 sm:grid-cols-3">
          <CountCard
            icon={FilePenLine}
            tone="bg-qroc/10 text-qroc"
            count={data.drafts}
            label={data.drafts === 1 ? "brouillon" : "brouillons"}
            emptyText="Aucun brouillon"
            action="soon"
          />
          <CountCard
            icon={CircleCheck}
            tone="bg-correct/10 text-correct"
            count={data.published}
            label={data.published === 1 ? "question publiée" : "questions publiées"}
            emptyText="Aucune question publiée"
          />
          <CountCard
            icon={Flag}
            tone="bg-wrong/10 text-wrong"
            count={data.reports}
            label={data.reports === 1 ? "signalement ouvert" : "signalements ouverts"}
            emptyText="Aucun signalement"
            action="soon"
          />
        </div>
      </WorkSection>

      <WorkSection title="Continuer la saisie">
        <LastExamCard exam={data.lastExam} />
      </WorkSection>

      <WorkSection title="Raccourcis">
        <div className="flex flex-wrap gap-2">
          <SoonShortcut icon={FilePlus2} label="Nouvelle question" />
        </div>
      </WorkSection>
    </div>
  );
}

function LastExamCard({ exam }: { exam: EditorLastExam | null }) {
  return (
    <Card className="py-0">
      <CardContent className="flex items-center gap-4 p-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <NotebookPen className="size-5" aria-hidden="true" />
        </span>
        {exam ? (
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {exam.moduleName} · {exam.sourceName} {exam.examYear} {periodLabel(exam.period)}
            </p>
            <p className="text-sm text-muted-foreground">{exam.questions === 1 ? "1 question saisie" : `${exam.questions} questions saisies`} par toi</p>
          </div>
        ) : (
          <p className="min-w-0 flex-1 text-sm text-muted-foreground">
            Tu n&apos;as encore saisi aucune question dans cette faculté. L&apos;éditeur arrive bientôt.
          </p>
        )}
        <SoonBadge className="shrink-0" />
      </CardContent>
    </Card>
  );
}
