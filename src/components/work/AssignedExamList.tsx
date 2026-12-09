"use client";

import Link from "next/link";
import { CircleCheck, ClipboardList, Plus, RotateCcw } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";

import { setAssignmentDoneAction } from "@/actions/admin/team";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { SourceKindBadge } from "@/components/admin/kit/SourceKindBadge";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { examAdminLabel } from "@/lib/admin/exams";
import { plural } from "@/lib/format";
import type { AdminExamRow } from "@/types/admin-exams";

interface AssignedExamListProps {
  faculty: string;
  /** Open first, then done (listAssignedExams). */
  exams: AdminExamRow[];
  now: number;
}

/** "Mes examens à saisir" (T1): the exams an admin gave the viewer, with their progress and "Terminé". */
export function AssignedExamList({ faculty, exams, now }: AssignedExamListProps) {
  const open = exams.filter((e) => !e.assignee?.doneAt);
  const done = exams.filter((e) => e.assignee?.doneAt);

  if (exams.length === 0) {
    return (
      <Empty className="rounded-2xl border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ClipboardList />
          </EmptyMedia>
          <EmptyTitle>Aucun examen ne t&apos;est attribué</EmptyTitle>
          <EmptyDescription>Un admin peut t&apos;attribuer des examens à saisir. En attendant, choisis-en un dans le tableau.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid gap-6">
      <section aria-labelledby="assigned-open" className="grid gap-3">
        <h2 id="assigned-open" className="text-sm font-semibold">
          À saisir · {open.length}
        </h2>
        {open.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tout est terminé. Bravo !</p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {open.map((exam) => (
              <li key={exam.id}>
                <AssignedExamCard faculty={faculty} exam={exam} now={now} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {done.length > 0 && (
        <section aria-labelledby="assigned-done" className="grid gap-3">
          <h2 id="assigned-done" className="text-sm font-semibold text-muted-foreground">
            Terminés · {done.length}
          </h2>
          <ul className="grid gap-3 lg:grid-cols-2">
            {done.map((exam) => (
              <li key={exam.id}>
                <AssignedExamCard faculty={faculty} exam={exam} now={now} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function AssignedExamCard({ faculty, exam, now }: { faculty: string; exam: AdminExamRow; now: number }) {
  const { path } = useWorkPaths();
  const [pending, start] = useTransition();
  const assignee = exam.assignee!;
  const isDone = assignee.doneAt !== null;
  const mine = exam.mine ?? 0;
  const total = exam.published + exam.drafts;

  function toggle() {
    start(async () => {
      const result = await setAssignmentDoneAction({ faculty, examId: exam.id, done: !isDone });
      if (!result.success) return void toast.error(result.error);
      toast.success(isDone ? "Examen rouvert." : "Examen marqué comme terminé. L'admin le voit dans la liste.");
    });
  }

  return (
    <Card className="h-full gap-3 px-4 py-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={path(`/exams/${exam.id}`)} className="font-medium hover:text-primary hover:underline">
            {examAdminLabel(exam)}
          </Link>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <SourceKindBadge kind={exam.kind} /> {exam.studyYearName}
          </p>
        </div>
        {isDone ? (
          <Badge variant="secondary" className="gap-1 bg-correct/10 text-correct">
            <CircleCheck aria-hidden="true" /> Terminé
          </Badge>
        ) : (
          <Badge variant="secondary">{mine === 0 ? "Pas commencé" : "En cours"}</Badge>
        )}
      </div>

      <p className="text-sm tabular-nums">
        Tu as saisi <span className="font-semibold">{plural(mine, "question")}</span>
        <span className="text-muted-foreground">
          {" "}
          · {total} au total ({exam.published} publiée{exam.published > 1 ? "s" : ""}, {plural(exam.drafts, "brouillon")}) · {exam.cases} cas
        </span>
      </p>
      <p className="text-xs text-muted-foreground">
        {isDone ? "Terminé " : "Attribué "}
        <RelativeTime iso={isDone ? assignee.doneAt! : assignee.assignedAt} now={now} />
      </p>

      <div className="flex flex-wrap gap-2">
        {!isDone && (
          <Button asChild size="sm">
            <Link href={path(`/exams/${exam.id}/questions/new`)}>
              <Plus aria-hidden="true" /> Question
            </Link>
          </Button>
        )}
        <Button asChild size="sm" variant="outline">
          <Link href={path(`/exams/${exam.id}`)}>Ouvrir</Link>
        </Button>
        <Button size="sm" variant="ghost" onClick={toggle} loading={pending}>
          {isDone ? <RotateCcw aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}
          {isDone ? "Rouvrir" : "Terminé"}
        </Button>
      </div>
    </Card>
  );
}
