import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, FilePenLine, FilePlus2, Flag, MessageSquareWarning, MessagesSquare, NotebookPen, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CountCard, WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { MyRequestsList } from "@/components/work/requests/MyRequestsList";
import { examAdminLabel } from "@/lib/admin/exams";
import { commentsPath } from "@/lib/comments/moderation";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { kindLabel } from "@/lib/sessions/filters";
import { listAssignedExams } from "@/server/admin/exams";
import { listMyRequests } from "@/server/admin/team";
import { requireFacultyAccess, requireStaffUser } from "@/server/auth";
import { getFacultyBySlug } from "@/server/faculties";
import { getEditorHomeData, type EditorLastExam } from "@/server/staff";

// The layout's title template only reaches child segments, not this page: the faculty is added here
export async function generateMetadata({ params }: PageProps<"/redaction/[faculty]">): Promise<Metadata> {
  const faculty = await getFacultyBySlug((await params).faculty);
  return { title: faculty ? `Accueil · ${faculty.name}` : "Accueil" };
}

/** Assigned exams listed on the home; the rest are on the exam picker's "À saisir". */
const ASSIGNED_ON_HOME = 5;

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
  const [user, data, assigned, requests] = await Promise.all([
    requireStaffUser(session.id),
    getEditorHomeData(session.id, faculty.id),
    listAssignedExams(faculty.id, session.id),
    listMyRequests(session.id, faculty.id),
  ]);
  const toType = assigned.filter((e) => !e.assignee?.doneAt);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <WorkHomeHeader eyebrow={`Gestion des questions · ${faculty.name}`} firstName={user.firstName} subtitle="Tes questions de cette faculté en un coup d'œil." />

      <WorkSection title="Mes questions">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CountCard
            icon={MessageSquareWarning}
            // Red only when something waits for them
            tone={data.sentBack > 0 ? "bg-wrong/10 text-wrong" : "bg-muted text-muted-foreground"}
            count={data.sentBack}
            label={data.sentBack === 1 ? "question renvoyée" : "questions renvoyées"}
            emptyText="Aucune question renvoyée"
            className={data.sentBack > 0 ? "border-wrong/40" : undefined}
            action={data.sentBack > 0 ? { href: editorFacultyPath(faculty.slug, "/questions?tab=sentBack"), label: "Corriger" } : undefined}
          />
          <CountCard
            icon={FilePenLine}
            tone="bg-qroc/10 text-qroc"
            count={data.drafts}
            label={data.drafts === 1 ? "brouillon" : "brouillons"}
            emptyText="Aucun brouillon"
            action={{ href: editorFacultyPath(faculty.slug, "/questions?status=draft%2Creview%2CsentBack"), label: "Mes questions" }}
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
            action={{ href: editorFacultyPath(faculty.slug, "/reports"), label: "Voir les signalements" }}
          />
          <CountCard
            icon={MessagesSquare}
            tone="bg-cas-clinique/10 text-cas-clinique"
            count={data.comments}
            label={data.comments === 1 ? "commentaire signalé" : "commentaires signalés"}
            emptyText="Aucun commentaire signalé"
            action={{ href: commentsPath(faculty.slug, {}, "editor"), label: "Voir les commentaires" }}
          />
        </div>
      </WorkSection>

      {toType.length > 0 && (
        <WorkSection
          title={`Mes examens à saisir · ${toType.length}`}
          action={
            <Button asChild variant="ghost" size="sm">
              <Link href={editorFacultyPath(faculty.slug, "/exams")}>Tout voir</Link>
            </Button>
          }
        >
          <Card className="gap-0 py-0">
            <ul className="divide-y">
              {toType.slice(0, ASSIGNED_ON_HOME).map((exam) => (
                <li key={exam.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <Link href={editorFacultyPath(faculty.slug, `/exams/${exam.id}`)} className="min-w-0 flex-1 font-medium hover:text-primary hover:underline">
                    {examAdminLabel(exam)} <span className="font-normal text-muted-foreground">· {kindLabel(exam.kind)}</span>
                  </Link>
                  <span className="text-sm text-muted-foreground tabular-nums">{(exam.mine ?? 0) === 0 ? "Pas commencé" : `${plural(exam.mine ?? 0, "question")} saisie${(exam.mine ?? 0) > 1 ? "s" : ""}`}</span>
                </li>
              ))}
            </ul>
          </Card>
        </WorkSection>
      )}

      <WorkSection title="Continuer la saisie">
        <LastExamCard exam={data.lastExam} slug={faculty.slug} />
      </WorkSection>

      {requests.open.length + requests.handled.length > 0 && (
        <WorkSection title="Mes demandes">
          <MyRequestsList slug={faculty.slug} requests={requests} />
        </WorkSection>
      )}

      <WorkSection title="Raccourcis">
        <div className="flex flex-wrap gap-2">
          {/* A question always starts from an exam */}
          <Button asChild variant="outline" className="h-10 rounded-xl">
            <Link href={editorFacultyPath(faculty.slug, "/exams")}>
              <FilePlus2 aria-hidden="true" /> Nouvelle question
            </Link>
          </Button>
        </div>
      </WorkSection>
    </div>
  );
}

function LastExamCard({ exam, slug }: { exam: EditorLastExam | null; slug: string }) {
  return (
    <Card className="py-0">
      <CardContent className="flex flex-wrap items-center gap-4 p-5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <NotebookPen className="size-5" aria-hidden="true" />
        </span>
        {exam ? (
          <>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{exam.label}</p>
              <p className="text-sm text-muted-foreground">{exam.questions === 1 ? "1 question saisie" : `${exam.questions} questions saisies`} par toi</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button asChild variant="outline" size="sm">
                <Link href={editorFacultyPath(slug, `/exams/${exam.id}`)}>Ouvrir l&apos;examen</Link>
              </Button>
              <Button asChild size="sm">
                <Link href={editorFacultyPath(slug, `/exams/${exam.id}/questions/new`)}>
                  <Plus aria-hidden="true" /> Question
                </Link>
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="min-w-0 flex-1 text-sm text-muted-foreground">Tu n&apos;as encore saisi aucune question dans cette faculté. Choisis un examen pour commencer.</p>
            <Button asChild size="sm" className="shrink-0">
              <Link href={editorFacultyPath(slug, "/exams")}>Choisir un examen</Link>
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
