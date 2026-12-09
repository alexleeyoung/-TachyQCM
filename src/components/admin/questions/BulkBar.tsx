"use client";

import { ArrowRightLeft, EyeOff, Inbox, Send, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { bulkDeleteAction, bulkPublishAction, bulkSendToReviewAction, bulkUnpublishAction } from "@/actions/admin/question-bank";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { ChangeCourseDialog } from "@/components/admin/questions/ChangeCourseDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { bulkCounts, sendableCount, sharedModule } from "@/lib/admin/question-bank";
import { plural } from "@/lib/format";
import type { BankOptions, BankRow, BulkResult } from "@/types/admin-question-bank";
import type { ActionResult } from "@/lib/admin/action-result";

interface BulkBarProps {
  rows: BankRow[];
  courses: BankOptions["courses"];
  canPublish: boolean;
  /** "Mes questions": "Envoyer en relecture" (their working drafts enter the admin queue). */
  canSendToReview?: boolean;
  onClear: () => void;
}

type Confirm = "publish" | "unpublish" | "delete";

const questions = (n: number) => plural(n, "question");

/** Sticky bar over the selection: Publier, Repasser en brouillon / Envoyer en relecture, Changer de cours, Supprimer. */
export function BulkBar({ rows, courses, canPublish, canSendToReview = false, onClear }: BulkBarProps) {
  const { slug: faculty } = useFaculty();
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [moving, setMoving] = useState(false);
  const [pending, startTransition] = useTransition();
  const { drafts, published } = bulkCounts(rows);
  const sendable = sendableCount(rows);
  const moduleId = sharedModule(rows);
  const ids = rows.map((r) => r.id);

  function run(action: (input: { faculty: string; ids: string[] }) => Promise<ActionResult<BulkResult>>, done: (r: BulkResult) => string) {
    startTransition(async () => {
      const result = await action({ faculty, ids });
      if (!result.success) return void toast.error(result.error);
      setConfirm(null);
      onClear();
      toast.success(done(result.data));
    });
  }

  const dialogs: Record<Confirm, { title: string; description: string; label: string; destructive?: boolean; go: () => void }> = {
    publish: {
      title: `Publier ${questions(drafts)} ?`,
      description: `${drafts > 1 ? "Elles seront visibles" : "Elle sera visible"} par les étudiants dès maintenant.${published > 0 ? ` ${questions(published)} déjà ${published > 1 ? "publiées sont ignorées" : "publiée est ignorée"}.` : ""}`,
      label: "Publier",
      go: () => run(bulkPublishAction, (r) => `${questions(r.changed)} ${r.changed > 1 ? "publiées" : "publiée"}.`),
    },
    unpublish: {
      title: `Repasser ${questions(published)} en brouillon ?`,
      description: "Les étudiants ne les auront plus dans leurs nouvelles sessions ; les sessions déjà créées les gardent.",
      label: "Repasser en brouillon",
      go: () => run(bulkUnpublishAction, (r) => `${questions(r.changed)} ${r.changed > 1 ? "repassées" : "repassée"} en brouillon.`),
    },
    delete: {
      title: `Supprimer ${questions(rows.length)} ?`,
      description: "Elles vont dans la corbeille de la faculté, d'où tu peux les restaurer. Les sessions qui les contiennent continuent de fonctionner.",
      label: "Supprimer",
      destructive: true,
      go: () => run(bulkDeleteAction, (r) => `${questions(r.changed)} ${r.changed > 1 ? "mises" : "mise"} à la corbeille.`),
    },
  };
  const open = confirm ? dialogs[confirm] : null;

  return (
    <>
      <Card role="region" aria-label="Actions sur la sélection" className="sticky bottom-4 z-20 flex-row flex-wrap items-center gap-2 px-3 py-2 shadow-lg">
        <span className="px-1 text-sm font-medium tabular-nums" aria-live="polite">
          {rows.length > 1 ? `${rows.length} choisies` : "1 choisie"}
        </span>
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {canPublish && (
            <>
              <Button size="sm" disabled={drafts === 0 || pending} onClick={() => setConfirm("publish")}>
                <Send /> Publier{drafts > 0 && drafts !== rows.length ? ` (${drafts})` : ""}
              </Button>
              <Button size="sm" variant="outline" disabled={published === 0 || pending} onClick={() => setConfirm("unpublish")}>
                <EyeOff /> Repasser en brouillon{published > 0 && published !== rows.length ? ` (${published})` : ""}
              </Button>
            </>
          )}
          {canSendToReview && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={sendable > 0 ? -1 : 0}>
                  <Button
                    size="sm"
                    disabled={sendable === 0 || pending}
                    onClick={() =>
                      run(bulkSendToReviewAction, (r) => `${questions(r.changed)} ${r.changed > 1 ? "envoyées" : "envoyée"} en relecture.`)
                    }
                  >
                    <Inbox /> Envoyer en relecture{sendable > 0 && sendable !== rows.length ? ` (${sendable})` : ""}
                  </Button>
                </span>
              </TooltipTrigger>
              {sendable === 0 && <TooltipContent>Aucun brouillon en cours parmi les questions choisies.</TooltipContent>}
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              {/* A span keeps the tooltip working on the disabled button */}
              <span tabIndex={moduleId ? -1 : 0}>
                <Button size="sm" variant="outline" disabled={!moduleId || pending} onClick={() => setMoving(true)}>
                  <ArrowRightLeft /> Changer de cours
                </Button>
              </span>
            </TooltipTrigger>
            {!moduleId && <TooltipContent>Les questions choisies sont dans plusieurs modules.</TooltipContent>}
          </Tooltip>
          <Button size="sm" variant="outline" className="text-destructive" disabled={pending} onClick={() => setConfirm("delete")}>
            <Trash2 /> Supprimer
          </Button>
        </div>
        <Button size="icon-sm" variant="ghost" onClick={onClear} aria-label="Vider la sélection">
          <X />
        </Button>
      </Card>

      {open && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setConfirm(null)}
          title={open.title}
          description={open.description}
          confirmLabel={open.label}
          destructive={open.destructive}
          pending={pending}
          onConfirm={open.go}
        />
      )}
      {moving && moduleId && (
        <ChangeCourseDialog
          ids={ids}
          courses={courses.filter((c) => c.moduleId === moduleId)}
          onClose={() => setMoving(false)}
          onDone={() => {
            setMoving(false);
            onClear();
          }}
        />
      )}
    </>
  );
}
