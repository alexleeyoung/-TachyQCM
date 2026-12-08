"use client";

import Link from "next/link";
import { ArrowLeft, CheckCheck, CornerDownLeft, Pencil, Send, Undo2 } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { reviewPublishAction, sendBackAction } from "@/actions/admin/question-bank";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { QuestionTypeBadge } from "@/components/admin/questions/BankBadges";
import { StudentPreview } from "@/components/questions/editor/StudentPreview";
import { useAdminFacultyPath, useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { nextAfterRemoval, REVIEW_NOTE_MAX, reviewKeyAction, stepIn } from "@/lib/admin/question-bank";
import { excerpt } from "@/lib/admin/exams";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ReviewItem, ReviewQueue as Queue } from "@/types/admin-question-bank";

interface ReviewQueueProps {
  queue: Queue;
  /** `?id=`: the question to open first (back from the editor). */
  initialId: string | null;
  now: number;
}

/** Elements where J / K / Enter / R are text, not shortcuts. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true'], [role='dialog']") !== null;
}

/** Enter on a button or a link clicks it; on the queue's own rows it publishes. */
function isOtherControl(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("button, a") !== null && target.closest("[data-review-item]") === null;
}

/**
 * "À relire": drafts oldest first, list on the left, the question as students will see it
 * (with its correction) on the right. Publier (Enter) and Renvoyer (R) move to the next
 * one at once; the server answer follows (refused → the question comes back).
 * Below 1024px: the list, then one question with "← Liste".
 */
export function ReviewQueue({ queue, initialId, now }: ReviewQueueProps) {
  const { slug: faculty } = useFaculty();
  const adminPath = useAdminFacultyPath();
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const items = useMemo(() => queue.items.filter((q) => !removed.has(q.id)), [queue.items, removed]);
  const ids = useMemo(() => items.map((q) => q.id), [items]);
  const [currentId, setCurrentId] = useState<string | null>(() => (initialId && ids.includes(initialId) ? initialId : (ids[0] ?? null)));
  const [detailOnPhone, setDetailOnPhone] = useState(initialId !== null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [noteError, setNoteError] = useState(false);
  const [pending, startTransition] = useTransition();
  const noteRef = useRef<HTMLTextAreaElement>(null);

  // The selection always points at a question still in the queue
  const current = items.find((q) => q.id === currentId) ?? items[0] ?? null;
  // Handled here (not on the server's refresh): what this screen removed and still waits for
  const doneHere = queue.items.length - items.length;
  const remaining = Math.max(0, queue.total - doneHere);

  const select = useCallback((id: string | null, openOnPhone = true) => {
    setCurrentId(id);
    setNoteError(false);
    if (openOnPhone) setDetailOnPhone(id !== null);
    // Kept in the URL so "Modifier" comes back to the same question (no server round trip)
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("id", id);
    else url.searchParams.delete("id");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  /** Removes the question at once, moves on, and puts it back if the server refuses. */
  const decide = useCallback(
    (item: ReviewItem, run: () => Promise<{ success: boolean; error?: string }>, done: string) => {
      const next = nextAfterRemoval(ids, item.id);
      setRemoved((r) => new Set(r).add(item.id));
      select(next, next !== null);
      startTransition(async () => {
        const result = await run();
        if (result.success) return void toast.success(done);
        toast.error(result.error);
        setRemoved((r) => {
          const back = new Set(r);
          back.delete(item.id);
          return back;
        });
      });
    },
    [ids, select],
  );

  const publish = useCallback(() => {
    if (!current) return;
    decide(current, () => reviewPublishAction({ faculty, id: current.id, expectedUpdatedAt: current.updatedAt }), "Question publiée.");
  }, [current, decide, faculty]);

  const sendBack = useCallback(() => {
    if (!current) return;
    const note = (notes[current.id] ?? "").trim();
    if (!note) {
      setNoteError(true);
      noteRef.current?.focus();
      return;
    }
    decide(
      current,
      () => sendBackAction({ faculty, id: current.id, expectedUpdatedAt: current.updatedAt, note }),
      `Renvoyée à ${current.authorName ?? "son auteur"} avec ton commentaire.`,
    );
  }, [current, decide, faculty, notes]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const action = reviewKeyAction({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        typing: isTyping(event.target),
      });
      // Not blocked while a previous answer is on its way: each decision is about another question
      if (!action) return;
      if (action === "publish" && isOtherControl(event.target)) return;
      event.preventDefault();
      if (action === "next" || action === "previous") return select(stepIn(ids, current?.id ?? null, action === "next" ? 1 : -1), false);
      if (action === "publish") return publish();
      sendBack();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ids, current, publish, sendBack, select]);

  if (!current) {
    return (
      <Card className="py-0">
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CheckCheck aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Rien à relire</EmptyTitle>
            <EmptyDescription>
              {queue.reviewedToday + doneHere > 0
                ? `${plural(queue.reviewedToday + doneHere, "question")} relue${queue.reviewedToday + doneHere > 1 ? "s" : ""} aujourd'hui. Les brouillons de l'équipe arriveront ici.`
                : "Les brouillons de l'équipe arriveront ici."}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="text-muted-foreground tabular-nums" aria-live="polite">
          <span className="font-medium text-foreground">{queue.reviewedToday + doneHere}</span> relue{queue.reviewedToday + doneHere > 1 ? "s" : ""} aujourd&apos;hui ·{" "}
          <span className="font-medium text-foreground">{remaining}</span> restante{remaining > 1 ? "s" : ""}
          {queue.total > queue.items.length && ` (les ${queue.items.length} plus anciennes affichées)`}
        </p>
        <p className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Kbd>J</Kbd> / <Kbd>K</Kbd> suivante / précédente · <Kbd>Entrée</Kbd> publier · <Kbd>R</Kbd> renvoyer
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <QueueList items={items} currentId={current.id} onSelect={(id) => select(id)} className={cn(detailOnPhone && "hidden lg:grid")} />

        <section aria-label="Question à relire" className={cn("grid gap-4", !detailOnPhone && "hidden lg:grid")}>
          <Button variant="ghost" size="sm" className="justify-self-start lg:hidden" onClick={() => setDetailOnPhone(false)}>
            <ArrowLeft /> Liste ({items.length})
          </Button>
          <ReviewHeader item={current} now={now} />
          <StudentPreview
            values={current.values}
            number={current.number}
            total={current.total}
            courseName={current.courseName}
            examLabel={current.examStudentLabel}
            clinicalCase={current.clinicalCase}
          />
          <ReviewActions
            item={current}
            note={notes[current.id] ?? ""}
            onNote={(text) => {
              setNotes((n) => ({ ...n, [current.id]: text }));
              if (text.trim()) setNoteError(false);
            }}
            noteError={noteError}
            noteRef={noteRef}
            editHref={adminPath(`/questions/${current.id}?from=review`)}
            pending={pending}
            onPublish={publish}
            onSendBack={sendBack}
          />
        </section>
      </div>
    </div>
  );
}

function QueueList({ items, currentId, onSelect, className }: { items: ReviewItem[]; currentId: string; onSelect: (id: string) => void; className?: string }) {
  return (
    <Card className={cn("gap-0 overflow-hidden py-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto", className)}>
      <ul aria-label="Questions à relire" className="divide-y">
        {items.map((q) => {
          const active = q.id === currentId;
          return (
            <li key={q.id}>
              <button
                type="button"
                data-review-item
                aria-current={active ? "true" : undefined}
                onClick={() => onSelect(q.id)}
                className={cn(
                  "grid w-full gap-1 px-3 py-2.5 text-left text-sm outline-none hover:bg-muted/50 focus-visible:bg-muted",
                  active && "bg-primary/8 shadow-[inset_3px_0_0_var(--color-primary)]",
                )}
              >
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className={cn("size-2 shrink-0 rounded-full", active ? "bg-primary" : "border border-muted-foreground/50")} aria-hidden="true" />
                  <span className="font-medium text-foreground tabular-nums">Q{q.number}</span>
                  <span className="truncate">{q.examAdminLabel}</span>
                  <span className="ml-auto shrink-0 truncate">{q.authorName ?? "—"}</span>
                </span>
                <span className="line-clamp-1 pl-4 text-xs">{excerpt(q.values.statement, 90)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function ReviewHeader({ item, now }: { item: ReviewItem; now: number }) {
  return (
    <header className="grid gap-1">
      <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
        <QuestionTypeBadge type={item.values.type} inCase={item.clinicalCase !== null} />
        <span>
          {item.examAdminLabel} · Q{item.number}
        </span>
      </h2>
      <p className="text-xs text-muted-foreground">
        Par {item.authorName ?? "un auteur supprimé"} · <RelativeTime iso={item.createdAt} now={now} /> · {item.courseName}
      </p>
    </header>
  );
}

interface ReviewActionsProps {
  item: ReviewItem;
  note: string;
  onNote: (text: string) => void;
  noteError: boolean;
  noteRef: React.RefObject<HTMLTextAreaElement | null>;
  editHref: string;
  pending: boolean;
  onPublish: () => void;
  onSendBack: () => void;
}

function ReviewActions({ item, note, onNote, noteError, noteRef, editHref, pending, onPublish, onSendBack }: ReviewActionsProps) {
  const noteId = useId();
  const errorId = useId();
  return (
    <Card className="gap-3 px-4 py-4">
      <div className="grid gap-1.5">
        <Label htmlFor={noteId}>Commentaire (si renvoi)</Label>
        <Textarea
          id={noteId}
          ref={noteRef}
          value={note}
          maxLength={REVIEW_NOTE_MAX}
          rows={3}
          placeholder={`Ce que ${item.authorName ?? "l'auteur"} doit corriger…`}
          aria-invalid={noteError || undefined}
          aria-describedby={noteError ? errorId : undefined}
          onChange={(e) => onNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              onSendBack();
            } else if (e.key === "Escape") e.currentTarget.blur();
          }}
        />
        {noteError && (
          <p id={errorId} className="text-xs text-destructive">
            Écris ce qu&apos;il faut corriger avant de renvoyer.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {pending && <span className="mr-auto text-xs text-muted-foreground">Enregistrement…</span>}
        <Button variant="outline" onClick={onSendBack}>
          <Undo2 /> Renvoyer <Kbd className="hidden lg:inline-flex">R</Kbd>
        </Button>
        <Button asChild variant="outline">
          <Link href={editHref}>
            <Pencil /> Modifier
          </Link>
        </Button>
        <Button onClick={onPublish}>
          <Send /> Publier
          <CornerDownLeft className="hidden lg:inline" aria-label="Entrée" />
        </Button>
      </div>
    </Card>
  );
}
