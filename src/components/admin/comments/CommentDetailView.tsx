"use client";

import Link from "next/link";
import { Ban, EyeOff, ShieldAlert, ThumbsUp } from "lucide-react";

import { CommentStatusBadge } from "@/components/admin/comments/CommentStatusBadge";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { QuestionTypeBadge } from "@/components/admin/questions/BankBadges";
import { StudentPreview } from "@/components/questions/editor/StudentPreview";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { userPath } from "@/lib/admin/users";
import { banSpan, commentReasonLabel } from "@/lib/comments/moderation";
import { plural } from "@/lib/format";
import type { CommentAlert, CommentDetail } from "@/types/comment-moderation";

/** The comment and its author, its alerts, the question as students see it (correction shown) and the question's other comments. */
export function CommentDetailView({ detail, now }: { detail: CommentDetail; now: number }) {
  // Sub admins can't open students' admin pages
  const admin = useWorkPaths().area === "admin";
  const author = admin ? (
    <Link href={userPath(detail.author.id)} className="font-semibold hover:underline">
      {detail.author.name}
    </Link>
  ) : (
    <span className="font-semibold">{detail.author.name}</span>
  );

  return (
    <div className="grid gap-4">
      <Card className="gap-3 px-4 py-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {author}
          {detail.author.staff && <Badge variant="secondary">Équipe</Badge>}
          <span className="text-xs text-muted-foreground">
            · <RelativeTime iso={detail.createdAt} now={now} />
            {detail.editedAt && " · modifié"}
          </span>
          <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
            · <ThumbsUp className="size-3" aria-hidden="true" /> {detail.upCount}
          </span>
          <CommentStatusBadge status={detail.status} className="ml-auto" />
        </div>
        <p className="text-[15px] leading-relaxed break-words whitespace-pre-line">{detail.body}</p>
        {detail.author.bannedUntil && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-wrong">
            <Ban className="size-3.5" aria-hidden="true" /> Banni des commentaires {banSpan(detail.author.bannedUntil)}
          </p>
        )}
      </Card>

      {(detail.status === "hidden" || detail.status === "deleted") && detail.hiddenByName !== null && (
        <Alert>
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            {detail.status === "deleted" ? "Supprimé" : "Masqué"} par {detail.hiddenByName}
            {detail.hiddenAt && (
              <>
                {" "}
                · <RelativeTime iso={detail.hiddenAt} now={now} />
              </>
            )}
          </AlertTitle>
          <AlertDescription>Raison montrée à l&apos;auteur : {commentReasonLabel(detail.hiddenReason)}</AlertDescription>
        </Alert>
      )}
      {detail.status === "pending" && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <EyeOff className="text-amber-600 dark:text-amber-300" aria-hidden="true" />
          <AlertTitle>Masqué automatiquement par les signalements</AlertTitle>
          <AlertDescription>Les étudiants ne le voient plus. Garde-le s&apos;il est correct, sinon masque-le avec une raison.</AlertDescription>
        </Alert>
      )}

      <AlertList alerts={detail.alerts} now={now} linkStudents={admin} />

      <section aria-label="Question commentée" className="grid gap-2">
        <h3 className="eyebrow flex flex-wrap items-center gap-2">
          <QuestionTypeBadge type={detail.question.values.type} inCase={detail.question.clinicalCase !== null} />
          {detail.question.examAdminLabel} · Q{detail.question.number}
          {detail.question.status === "DRAFT" && <StatusBadge status="draft" />}
        </h3>
        <StudentPreview
          values={detail.question.values}
          number={detail.question.number}
          total={detail.question.total}
          courseName={detail.question.courseName}
          examLabel={detail.question.examStudentLabel}
          clinicalCase={detail.question.clinicalCase}
        />
      </section>

      {detail.siblings.length > 0 && (
        <Card className="gap-0 py-0">
          <h3 className="border-b px-4 py-3 text-sm font-semibold">
            Autres commentaires de la question ({detail.siblingsTotal})
            {detail.siblingsTotal > detail.siblings.length && (
              <span className="font-normal text-muted-foreground"> · les {detail.siblings.length} plus utiles</span>
            )}
          </h3>
          <ul className="divide-y">
            {detail.siblings.map((s) => (
              <li key={s.id} className="grid gap-1 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{s.authorName}</span>· <RelativeTime iso={s.createdAt} now={now} />
                  <span className="flex items-center gap-1 tabular-nums">
                    · <ThumbsUp className="size-3" aria-hidden="true" /> {s.upCount}
                  </span>
                  {s.status !== "visible" && <CommentStatusBadge status={s.status} className="ml-auto" />}
                </div>
                <p className="line-clamp-4 break-words whitespace-pre-line">{s.body}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function AlertList({ alerts, now, linkStudents }: { alerts: CommentAlert[]; now: number; linkStudents: boolean }) {
  if (alerts.length === 0) return <p className="text-sm text-muted-foreground">Aucun signalement sur ce commentaire.</p>;
  const open = alerts.filter((a) => a.status === "OPEN").length;
  return (
    <Card className="gap-0 py-0">
      <h3 className="border-b px-4 py-3 text-sm font-semibold">
        {plural(alerts.length, "signalement")}
        {open > 0 && open < alerts.length && <span className="font-normal text-muted-foreground"> · {open} ouverts</span>}
      </h3>
      <ul className="divide-y">
        {alerts.map((a) => (
          <li key={a.id} className="grid gap-1.5 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline">{commentReasonLabel(a.reason)}</Badge>
              {a.staff && <Badge variant="secondary">Équipe</Badge>}
              {a.status !== "OPEN" && (
                <span className="text-xs text-muted-foreground">{a.status === "ACCEPTED" ? "Accepté" : "Rejeté"}</span>
              )}
              <span className="ml-auto text-xs text-muted-foreground">
                {linkStudents ? (
                  <Link href={userPath(a.studentId)} className="font-medium text-foreground hover:underline">
                    {a.studentName}
                  </Link>
                ) : (
                  <span className="font-medium text-foreground">{a.studentName}</span>
                )}{" "}
                · <RelativeTime iso={a.createdAt} now={now} />
              </span>
            </div>
            {a.message ? <p className="whitespace-pre-line">« {a.message} »</p> : <p className="text-muted-foreground italic">Pas de message.</p>}
            {a.handledAt && (
              <p className="text-xs text-muted-foreground">
                Traité par {a.handledByName ?? "un compte supprimé"} · <RelativeTime iso={a.handledAt} now={now} />
              </p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function CommentDetailSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement du commentaire…</span>
      <Skeleton className="h-28 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-72 w-full rounded-2xl" />
    </div>
  );
}
