"use client";

import { ArrowRightLeft, Trash2, X } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { bulkDeleteAction } from "@/actions/admin/question-bank";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { ChangeCourseDialog } from "@/components/admin/questions/ChangeCourseDialog";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { sharedModule } from "@/lib/admin/question-bank";
import { plural } from "@/lib/format";
import type { BankOptions, BankRow } from "@/types/admin-question-bank";

interface BulkBarProps {
  rows: BankRow[];
  courses: BankOptions["courses"];
  onClear: () => void;
}

const questions = (n: number) => plural(n, "question");

/** Sticky bar over the selection: Changer de cours, Supprimer. */
export function BulkBar({ rows, courses, onClear }: BulkBarProps) {
  const { slug: faculty } = useFaculty();
  const [deleting, setDeleting] = useState(false);
  const [moving, setMoving] = useState(false);
  const [pending, startTransition] = useTransition();
  const moduleId = sharedModule(rows);
  const ids = rows.map((r) => r.id);

  function remove() {
    startTransition(async () => {
      const result = await bulkDeleteAction({ faculty, ids });
      if (!result.success) return void toast.error(result.error);
      setDeleting(false);
      onClear();
      const { changed } = result.data;
      toast.success(`${questions(changed)} ${changed > 1 ? "mises" : "mise"} à la corbeille.`);
    });
  }

  return (
    <>
      <Card role="region" aria-label="Actions sur la sélection" className="sticky bottom-4 z-20 flex-row flex-wrap items-center gap-2 px-3 py-2 shadow-lg">
        <span className="px-1 text-sm font-medium tabular-nums" aria-live="polite">
          {rows.length > 1 ? `${rows.length} choisies` : "1 choisie"}
        </span>
        <div className="flex flex-1 flex-wrap items-center gap-2">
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
          <Button size="sm" variant="outline" className="text-destructive" disabled={pending} onClick={() => setDeleting(true)}>
            <Trash2 /> Supprimer
          </Button>
        </div>
        <Button size="icon-sm" variant="ghost" onClick={onClear} aria-label="Vider la sélection">
          <X />
        </Button>
      </Card>

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Supprimer ${questions(rows.length)} ?`}
        description="Les étudiants ne les auront plus dans leurs nouvelles sessions. Elles vont dans la corbeille de la faculté, d'où tu peux les restaurer ; les sessions qui les contiennent continuent de fonctionner."
        confirmLabel="Supprimer"
        destructive
        pending={pending}
        onConfirm={remove}
      />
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
