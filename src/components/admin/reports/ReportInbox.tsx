"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, BadgeCheck, CheckCheck, Pencil, ShieldCheck, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { checkCorrectionAction, fixReportsAction, rejectReportsAction, reportGroupAction } from "@/actions/admin/reports";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { QuestionTypeBadge } from "@/components/admin/questions/BankBadges";
import { RejectDialog } from "@/components/admin/reports/RejectDialog";
import { ReportGroupDetail, ReportGroupDetailSkeleton } from "@/components/admin/reports/ReportGroupDetail";
import { ReportReasonBadge, SuspectBadge } from "@/components/admin/reports/ReportReasonBadge";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import type { ActionResult } from "@/lib/admin/action-result";
import { nextAfterRemoval, stepIn } from "@/lib/admin/question-bank";
import { mainReason, reportEditorPath, reportKeyAction, type ReportTab } from "@/lib/admin/reports";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ReportGroup, ReportGroupDetail as Detail, ReportList } from "@/types/admin-reports";

interface ReportInboxProps {
  tab: ReportTab;
  list: ReportList;
  /** The detail of `initialId` (or of the first item), read with the page. */
  initialDetail: Detail | null;
  initialId: string | null;
  /** Back from the editor after saving: "Corrigé" is highlighted on that question. */
  saved: boolean;
  /** Filters or search narrow the list. */
  filtered: boolean;
  now: number;
}

/** Elements where J / K / E / F / R are text, not shortcuts. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true'], [role='dialog']") !== null;
}

const EMPTY: Record<ReportTab, { title: string; text: string }> = {
  open: { title: "Aucun signalement ouvert", text: "Les signalements des étudiants arriveront ici, regroupés par question." },
  fixed: { title: "Aucun signalement corrigé", text: "Les questions corrigées depuis la boîte apparaîtront ici." },
  rejected: { title: "Aucun signalement rejeté", text: "Les signalements rejetés apparaîtront ici avec leur note." },
  suspect: {
    title: "Aucune question suspecte",
    text: "Une question apparaît ici quand la majorité des étudiants choisit une option marquée fausse.",
  },
};

/**
 * Reports grouped by question, most urgent first (list left, detail right; below 1024px
 * the list, then one question). Corrigé (F) and Rejeter (R) close every open report the
 * admin sees and move to the next question at once; refused → the question comes back.
 */
export function ReportInbox({ tab, list, initialDetail, initialId, saved, filtered, now }: ReportInboxProps) {
  const { slug: faculty } = useFaculty();
  const router = useRouter();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const items = useMemo(() => list.groups.filter((g) => !removed.has(g.questionId)), [list.groups, removed]);
  const ids = useMemo(() => items.map((g) => g.questionId), [items]);
  const [currentId, setCurrentId] = useState<string | null>(() => (initialId && ids.includes(initialId) ? initialId : (ids[0] ?? null)));
  const [detailOnPhone, setDetailOnPhone] = useState(initialId !== null);
  const [details, setDetails] = useState<Record<string, Detail>>(() => (initialDetail ? { [initialDetail.questionId]: initialDetail } : {}));
  const [failed, setFailed] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [, startTransition] = useTransition();

  const current = items.find((g) => g.questionId === currentId) ?? items[0] ?? null;
  const detail = current ? details[current.questionId] : undefined;
  // "Corrigé" is the next step after an edit made from here
  const highlightFix = saved && tab === "open" && current?.questionId === initialId;
  const canClose = tab === "open";

  // The selected question's detail, read once per question (kept while the page lives)
  useEffect(() => {
    const id = current?.questionId;
    if (!id || details[id]) return;
    let cancelled = false;
    (async () => {
      const result = await reportGroupAction({ faculty, questionId: id }).catch(() => null);
      if (cancelled) return;
      if (result?.success) setDetails((all) => ({ ...all, [id]: result.data }));
      else setFailed(id);
    })();
    return () => {
      cancelled = true;
    };
  }, [current?.questionId, details, faculty]);

  const select = useCallback((id: string | null, openOnPhone = true) => {
    setCurrentId(id);
    setFailed(null);
    setRejecting(false);
    if (openOnPhone) setDetailOnPhone(id !== null);
    // In the URL so a refresh (or the editor's way back) reopens the same question
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("id", id);
    else url.searchParams.delete("id");
    url.searchParams.delete("saved");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  /** Removes the question at once, moves on, and puts it back if the server refuses. */
  const decide = useCallback(
    (group: ReportGroup, run: () => Promise<ActionResult<unknown>>, done: (data: unknown) => string) => {
      const next = nextAfterRemoval(ids, group.questionId);
      setRemoved((r) => new Set(r).add(group.questionId));
      select(next, next !== null);
      startTransition(async () => {
        const result = await run();
        if (result.success) return void toast.success(done(result.data));
        toast.error(result.error);
        setRemoved((r) => {
          const back = new Set(r);
          back.delete(group.questionId);
          return back;
        });
      });
    },
    [ids, select],
  );

  /** The open reports the admin sees: one arriving meanwhile stays open. */
  const openIds = useCallback((d: Detail) => d.reports.filter((r) => r.status === "OPEN").map((r) => r.id), []);

  const fix = useCallback(() => {
    if (!current || !detail || !canClose) return;
    const reportIds = openIds(detail);
    decide(
      current,
      () => fixReportsAction({ faculty, questionId: current.questionId, reportIds }),
      (data) => {
        const thanked = (data as { thanked: number }).thanked;
        return `Marqué corrigé.${thanked > 0 ? ` ${plural(thanked, "étudiant")} remercié${thanked > 1 ? "s" : ""} par email.` : ""}`;
      },
    );
  }, [canClose, current, decide, detail, faculty, openIds]);

  const reject = useCallback(
    (note: string) => {
      if (!current || !detail) return;
      const reportIds = openIds(detail);
      setRejecting(false);
      decide(current, () => rejectReportsAction({ faculty, questionId: current.questionId, reportIds, note }), () => "Signalements rejetés.");
    },
    [current, decide, detail, faculty, openIds],
  );

  const checkCorrection = useCallback(() => {
    if (!current) return;
    decide(
      current,
      () => checkCorrectionAction({ faculty, questionId: current.questionId, suspect: current.suspect }),
      () => "Correction vérifiée : la question sort de la liste jusqu'à sa prochaine modification.",
    );
  }, [current, decide, faculty]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const action = reportKeyAction({ key: event.key, ctrlKey: event.ctrlKey, metaKey: event.metaKey, altKey: event.altKey, typing: isTyping(event.target) });
      if (!action || !current) return;
      if (action === "next" || action === "previous") {
        event.preventDefault();
        return select(stepIn(ids, current.questionId, action === "next" ? 1 : -1), false);
      }
      if (action === "edit") {
        event.preventDefault();
        return router.push(reportEditorPath(faculty, current.questionId));
      }
      if (!canClose || !detail) return;
      event.preventDefault();
      if (action === "fixed") fix();
      else setRejecting(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canClose, current, detail, faculty, fix, ids, router, select]);

  if (!current) {
    const empty = EMPTY[tab];
    return (
      <Card className="py-0">
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCheck aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>{filtered ? "Aucune question ne correspond aux filtres" : empty.title}</EmptyTitle>
            <EmptyDescription>{filtered ? "Retire un filtre pour voir les autres questions." : empty.text}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    );
  }

  const openCount = detail ? openIds(detail).length : current.count;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground tabular-nums" aria-live="polite">
          {plural(items.length, "question")}
          {list.total > list.groups.length && ` (les ${list.groups.length} premières sur ${list.total})`}
        </p>
        <p className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Kbd>J</Kbd> / <Kbd>K</Kbd> suivante / précédente · <Kbd>E</Kbd> modifier
          {canClose && (
            <>
              {" "}
              · <Kbd>F</Kbd> corrigé · <Kbd>R</Kbd> rejeter
            </>
          )}
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start">
        <GroupList tab={tab} items={items} currentId={current.questionId} onSelect={(id) => select(id)} now={now} className={cn(detailOnPhone && "hidden lg:grid")} />

        <section aria-label="Question signalée" className={cn("grid gap-4", !detailOnPhone && "hidden lg:grid")}>
          <Button variant="ghost" size="sm" className="justify-self-start lg:hidden" onClick={() => setDetailOnPhone(false)}>
            <ArrowLeft /> Liste ({items.length})
          </Button>

          <Card className={cn("sticky top-16 z-10 flex-row flex-wrap items-center gap-2 px-4 py-3", highlightFix && "ring-2 ring-emerald-500/60")}>
            {highlightFix && <p className="w-full text-sm font-medium text-emerald-700 dark:text-emerald-400">Question enregistrée : marque les signalements comme corrigés.</p>}
            <Button asChild variant="outline">
              <Link href={reportEditorPath(faculty, current.questionId)}>
                <Pencil /> Modifier la question <Kbd className="hidden lg:inline-flex">E</Kbd>
              </Link>
            </Button>
            {canClose && (
              <>
                <Button variant="outline" disabled={!detail} onClick={() => setRejecting(true)}>
                  <X /> Rejeter… <Kbd className="hidden lg:inline-flex">R</Kbd>
                </Button>
                <Button disabled={!detail} onClick={fix} className={cn("sm:ml-auto", highlightFix && "bg-emerald-600 text-white hover:bg-emerald-600/90")}>
                  <BadgeCheck /> Corrigé ({openCount}) <Kbd className="hidden lg:inline-flex">F</Kbd>
                </Button>
              </>
            )}
            {tab === "suspect" && (
              <Button variant="outline" className="sm:ml-auto" onClick={checkCorrection}>
                <ShieldCheck /> Correction vérifiée
              </Button>
            )}
          </Card>

          {detail ? (
            <ReportGroupDetail detail={detail} now={now} />
          ) : failed === current.questionId ? (
            <p className="text-sm text-destructive">Impossible de charger cette question. Recharge la page.</p>
          ) : (
            <ReportGroupDetailSkeleton />
          )}
        </section>
      </div>

      <RejectDialog open={rejecting} onOpenChange={setRejecting} count={openCount} onConfirm={reject} />
    </div>
  );
}

interface GroupListProps {
  tab: ReportTab;
  items: ReportGroup[];
  currentId: string;
  onSelect: (id: string) => void;
  now: number;
  className?: string;
}

function GroupList({ tab, items, currentId, onSelect, now, className }: GroupListProps) {
  return (
    <Card className={cn("gap-0 overflow-hidden py-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto", className)}>
      <ul aria-label="Questions signalées" className="divide-y">
        {items.map((g) => {
          const active = g.questionId === currentId;
          const reason = mainReason(g.reasons);
          const time = tab === "open" ? g.newestAt : tab === "suspect" ? null : g.handledAt;
          return (
            <li key={g.questionId}>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() => onSelect(g.questionId)}
                className={cn(
                  "grid w-full gap-1.5 px-3 py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted",
                  active && "bg-primary/8 shadow-[inset_3px_0_0_var(--color-primary)]",
                )}
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <QuestionTypeBadge type={g.type} inCase={g.inCase} />
                  <span className="font-medium text-foreground tabular-nums">Q{g.number}</span>
                  <span className="truncate">{g.examAdminLabel}</span>
                </span>
                <span className="line-clamp-1 text-xs">{g.excerpt}</span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  {reason && <ReportReasonBadge reason={reason} count={g.reasons[reason]} />}
                  {g.count > 1 && <span className="tabular-nums">{plural(g.count, "signalement")}</span>}
                  {g.suspect && <SuspectBadge suspect={g.suspect} short />}
                  <span className="ml-auto flex items-center gap-1">
                    {tab !== "open" && tab !== "suspect" && g.handledByName && <span className="truncate">{g.handledByName} ·</span>}
                    {time && <RelativeTime iso={time} now={now} />}
                  </span>
                </span>
                <span className="truncate text-xs text-muted-foreground">Auteur : {g.authorName ?? "—"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
