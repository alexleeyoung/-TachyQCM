"use client";

import Link from "next/link";
import { BadgeCheck, CircleX, History, Megaphone, ShieldCheck, TriangleAlert } from "lucide-react";

import { StaffCommentsCard } from "@/components/admin/comments/StaffCommentsCard";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { QuestionTypeBadge } from "@/components/admin/questions/BankBadges";
import { ReportReasonBadge } from "@/components/admin/reports/ReportReasonBadge";
import { StudentPreview } from "@/components/questions/editor/StudentPreview";
import { useWorkPaths } from "@/components/work/WorkPathsProvider";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { suspectText } from "@/lib/admin/reports";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import type { ReportClosure, ReportEntry, ReportGroupDetail as Detail } from "@/types/admin-reports";

/** The question as stored (correction visible), the students' choices, every report and past decisions. */
export function ReportGroupDetail({ detail, now }: { detail: Detail; now: number }) {
  // Sub admins can't open students' admin pages
  const workspace = useWorkPaths().area === "editor";
  return (
    <div className="grid gap-4">
      <header className="grid gap-1">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
          <QuestionTypeBadge type={detail.values.type} inCase={detail.clinicalCase !== null} />
          <span>
            {detail.examAdminLabel} · Q{detail.number}
          </span>
          {detail.status === "DRAFT" && <StatusBadge status="draft" />}
        </h2>
        <p className="text-xs text-muted-foreground">
          Par {detail.authorName ?? "un auteur supprimé"} · {detail.courseName}
        </p>
      </header>

      {detail.escalation && (
        <Alert className="border-orange-500/40 bg-orange-500/5">
          <Megaphone className="text-orange-600 dark:text-orange-300" aria-hidden="true" />
          <AlertTitle>
            {workspace ? "Envoyée à un admin" : `${detail.escalation.byName ?? "Un sous-admin"} demande l'avis d'un admin`} ·{" "}
            <RelativeTime iso={detail.escalation.at} now={now} />
          </AlertTitle>
          <AlertDescription className="whitespace-pre-line">« {detail.escalation.note} »</AlertDescription>
        </Alert>
      )}

      {detail.suspect && (
        <Alert className="border-violet-500/40 bg-violet-500/5">
          <TriangleAlert className="text-violet-600 dark:text-violet-300" aria-hidden="true" />
          <AlertTitle>{suspectText(detail.suspect)}</AlertTitle>
          <AlertDescription>
            Sur {plural(detail.suspect.total, "réponse")} d&apos;étudiants. Une option marquée fausse choisie par la majorité : vérifie la correction.
          </AlertDescription>
        </Alert>
      )}

      <StudentPreview
        values={detail.values}
        number={detail.number}
        total={detail.total}
        courseName={detail.courseName}
        examLabel={detail.examStudentLabel}
        clinicalCase={detail.clinicalCase}
        optionStats={detail.optionStats}
      />
      {!detail.optionStats && detail.values.type !== "QROC" && (
        <p className="text-xs text-muted-foreground">Aucun étudiant n&apos;a encore répondu à cette question.</p>
      )}

      <ReportList reports={detail.reports} now={now} linkStudents={!workspace} />
      {detail.comments.total > 0 && <StaffCommentsCard summary={detail.comments} />}
      {detail.closures.length > 0 && <ClosureList closures={detail.closures} now={now} />}
    </div>
  );
}

function ReportList({ reports, now, linkStudents }: { reports: ReportEntry[]; now: number; linkStudents: boolean }) {
  if (reports.length === 0) return null;
  const open = reports.filter((r) => r.status === "OPEN").length;
  return (
    <Card className="gap-0 py-0">
      <h3 className="border-b px-4 py-3 text-sm font-semibold">
        Signalements ({reports.length}){open > 0 && open < reports.length && <span className="font-normal text-muted-foreground"> · {open} ouverts</span>}
      </h3>
      <ul className="divide-y">
        {reports.map((r) => (
          <li key={r.id} className="grid gap-1.5 px-4 py-3 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <ReportReasonBadge reason={r.reason} />
              {r.status !== "OPEN" && <StatusBadge status={r.status === "FIXED" ? "fixed" : "rejected"} />}
              <span className="ml-auto text-xs text-muted-foreground">
                {linkStudents ? (
                  <Link href={`${ADMIN_ROOT}/users/${r.studentId}`} className="font-medium text-foreground hover:underline">
                    {r.studentName}
                  </Link>
                ) : (
                  <span className="font-medium text-foreground">{r.studentName}</span>
                )}{" "}
                · <RelativeTime iso={r.createdAt} now={now} />
              </span>
            </div>
            {r.message ? (
              <p className="whitespace-pre-line">« {r.message} »</p>
            ) : (
              <p className="text-muted-foreground italic">Pas de message.</p>
            )}
            {r.handledAt && (
              <p className="text-xs text-muted-foreground">
                Traité par {r.handledByName ?? "un compte supprimé"} · <RelativeTime iso={r.handledAt} now={now} />
              </p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

const CLOSURE_LOOK = {
  FIXED: { icon: BadgeCheck, label: "Corrigé", className: "text-emerald-600 dark:text-emerald-400" },
  REJECTED: { icon: CircleX, label: "Rejeté", className: "text-muted-foreground" },
  CHECKED: { icon: ShieldCheck, label: "Correction vérifiée", className: "text-violet-600 dark:text-violet-300" },
  ESCALATED: { icon: Megaphone, label: "Escaladé", className: "text-orange-600 dark:text-orange-300" },
} as const;

function ClosureList({ closures, now }: { closures: ReportClosure[]; now: number }) {
  return (
    <section aria-label="Historique" className="grid gap-2">
      <h3 className="eyebrow flex items-center gap-1.5">
        <History className="size-3.5" aria-hidden="true" /> Historique
      </h3>
      <ul className="grid gap-2 text-sm">
        {closures.map((c) => {
          const look = CLOSURE_LOOK[c.kind];
          return (
            <li key={`${c.at}-${c.kind}`} className="flex gap-2">
              <look.icon className={`mt-0.5 size-4 shrink-0 ${look.className}`} aria-hidden="true" />
              <div className="min-w-0">
                <p>
                  <span className="font-medium">{look.label}</span>
                  {c.count > 0 && ` · ${plural(c.count, "signalement")}`} · {c.actorName ?? "compte supprimé"} · <RelativeTime iso={c.at} now={now} />
                </p>
                {c.note && <p className="text-muted-foreground">« {c.note} »</p>}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ReportGroupDetailSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement de la question…</span>
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-72 w-full rounded-2xl" />
      <Skeleton className="h-32 w-full rounded-2xl" />
    </div>
  );
}
