"use client";

import { ArrowLeft, PartyPopper } from "lucide-react";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { approveProofAction, proofImageUrlAction, rejectProofAction } from "@/actions/admin-payments";
import { ProofListItem } from "@/components/admin/payments/ProofListItem";
import { ProofReviewPanel } from "@/components/admin/payments/ProofReviewPanel";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Kbd } from "@/components/ui/kbd";
import { paymentKeyAction } from "@/lib/admin/payments";
import { nextAfterRemoval, stepIn } from "@/lib/admin/question-bank";
import { plural } from "@/lib/format";
import type { RejectionReason } from "@/lib/subscriptions/receipts";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/admin/action-result";
import type { PendingProof } from "@/types/subscription";

/** Presigned links last 5 min: reuse one for 4. */
const IMAGE_LINK_MS = 4 * 60 * 1000;

interface ProofQueueProps {
  proofs: PendingProof[];
  /** "à Oran" when one faculty is selected (empty state). */
  facultyName: string | null;
  now: number;
}

/** Elements where J / K / A / R are text, not shortcuts. */
function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable='true'], [role='dialog']") !== null;
}

/**
 * "À vérifier": receipts oldest first, list on the left, the selected receipt large on the
 * right. Approuver (A) and Refuser (R) move to the next receipt at once; the server answer
 * follows (refused → the receipt comes back). Below 1024px: the list, then one receipt.
 */
export function ProofQueue({ proofs, facultyName, now }: ProofQueueProps) {
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const items = useMemo(() => proofs.filter((p) => !removed.has(p.id)), [proofs, removed]);
  const ids = useMemo(() => items.map((p) => p.id), [items]);
  const [currentId, setCurrentId] = useState<string | null>(ids[0] ?? null);
  const [detailOnPhone, setDetailOnPhone] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [images, setImages] = useState<Record<string, { url: string | null; at: number }>>({});
  const [, startTransition] = useTransition();

  const current = items.find((p) => p.id === currentId) ?? items[0] ?? null;
  const image = current ? images[current.id] : undefined;

  // Load the selected receipt's image (a fresh 5-min link when the cached one is old)
  useEffect(() => {
    if (!current?.hasImage) return;
    const cached = images[current.id];
    if (cached && Date.now() - cached.at < IMAGE_LINK_MS) return;
    let cancelled = false;
    (async () => {
      const url = await proofImageUrlAction(current.id).catch(() => null);
      if (!cancelled) setImages((all) => ({ ...all, [current.id]: { url, at: Date.now() } }));
    })();
    return () => {
      cancelled = true;
    };
  }, [current?.id, current?.hasImage, images]);

  const select = useCallback((id: string | null, openOnPhone = true) => {
    setCurrentId(id);
    setRejecting(false);
    if (openOnPhone) setDetailOnPhone(id !== null);
  }, []);

  const decide = useCallback(
    (proof: PendingProof, run: () => Promise<ActionResult<null>>, done: string) => {
      const next = nextAfterRemoval(ids, proof.id);
      setRemoved((r) => new Set(r).add(proof.id));
      select(next, next !== null);
      startTransition(async () => {
        const result = await run();
        if (result.success) return void toast.success(done);
        toast.error(result.error);
        setRemoved((r) => {
          const back = new Set(r);
          back.delete(proof.id);
          return back;
        });
      });
    },
    [ids, select],
  );

  const approve = useCallback(() => {
    if (!current) return;
    decide(current, () => approveProofAction({ proofId: current.id }), `Reçu approuvé : ${current.yearName} activée.`);
  }, [current, decide]);

  const reject = useCallback(
    (reason: RejectionReason, details: string) => {
      if (!current) return;
      decide(
        current,
        () => rejectProofAction({ proofId: current.id, reason, details }),
        "Reçu refusé. L'étudiant a été prévenu.",
      );
    },
    [current, decide],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const action = paymentKeyAction({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        typing: isTyping(event.target),
      });
      if (!action || !current) return;
      event.preventDefault();
      if (action === "next" || action === "previous") return select(stepIn(ids, current.id, action === "next" ? 1 : -1), false);
      // While the reject form is open, A is not an approval (the admin is choosing a reason)
      if (action === "approve") return rejecting ? undefined : approve();
      setRejecting(true);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ids, current, approve, select, rejecting]);

  if (!current) {
    return (
      <Card className="py-0">
        <Empty className="py-14">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PartyPopper aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>Aucun reçu en attente{facultyName ? ` à ${facultyName}` : ""}</EmptyTitle>
            <EmptyDescription>Les reçus envoyés par les étudiants arriveront ici, du plus ancien au plus récent.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </Card>
    );
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <p className="font-medium" aria-live="polite">
          {plural(items.length, "reçu")} en attente
          {proofs.length >= 100 && <span className="font-normal text-muted-foreground"> (les 100 plus anciens affichés)</span>}
        </p>
        <p className="hidden items-center gap-1.5 text-xs text-muted-foreground lg:flex">
          <Kbd>J</Kbd> / <Kbd>K</Kbd> suivant / précédent · <Kbd>A</Kbd> approuver · <Kbd>R</Kbd> refuser
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] lg:items-start">
        <Card className={cn("gap-0 overflow-hidden py-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto", detailOnPhone && "hidden lg:flex")}>
          <ul aria-label="Reçus en attente" className="divide-y">
            {items.map((p) => (
              <li key={p.id}>
                <ProofListItem proof={p} active={p.id === current.id} now={now} onSelect={() => select(p.id)} />
              </li>
            ))}
          </ul>
        </Card>

        <section aria-label="Reçu à vérifier" className={cn("grid gap-3", !detailOnPhone && "hidden lg:grid")}>
          <Button variant="ghost" size="sm" className="justify-self-start lg:hidden" onClick={() => setDetailOnPhone(false)}>
            <ArrowLeft /> Liste ({items.length})
          </Button>
          <ProofReviewPanel
            key={current.id}
            proof={current}
            imageUrl={image?.url ?? null}
            imageLoading={image === undefined}
            rejecting={rejecting}
            onRejectingChange={setRejecting}
            onApprove={approve}
            onReject={reject}
            now={now}
          />
        </section>
      </div>
    </div>
  );
}
