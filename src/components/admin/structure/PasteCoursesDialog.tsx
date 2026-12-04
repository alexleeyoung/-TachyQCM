"use client";

import { useId, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { createCoursesAction } from "@/actions/admin/modules";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PASTE_MAX, parseCourseList, type PastedLineStatus } from "@/lib/admin/courses";
import { cn } from "@/lib/utils";

const STATUS: Record<PastedLineStatus, { label: string; className: string } | null> = {
  new: null,
  duplicate: { label: "Doublon", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  exists: { label: "Existe déjà", className: "bg-muted text-muted-foreground" },
  invalid: { label: "2 à 120 caractères", className: "bg-destructive/10 text-destructive" },
};

interface PasteCoursesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  moduleId: string;
  moduleName: string;
  /** Names already in the module (flagged in the preview). */
  existing: string[];
}

/** "Coller une liste": one course per line from a syllabus, preview with duplicates flagged, all created at once. */
export function PasteCoursesDialog({ open, onOpenChange, moduleId, moduleName, existing }: PasteCoursesDialogProps) {
  const [text, setText] = useState("");
  const [pending, startTransition] = useTransition();
  const inputId = useId();
  const parsed = useMemo(() => parseCourseList(text, existing), [text, existing]);
  const count = parsed.toCreate.length;
  const tooMany = count > PASTE_MAX;
  const { slug: faculty } = useFaculty();

  function change(next: boolean) {
    if (pending) return;
    if (!next) setText("");
    onOpenChange(next);
  }

  function create() {
    startTransition(async () => {
      const result = await createCoursesAction({ faculty, moduleId, names: parsed.toCreate });
      if (!result.success) return void toast.error(result.error);
      const n = result.data.ids.length;
      toast.success(`${n} cours ajouté${n > 1 ? "s" : ""} à ${moduleName}.`);
      setText("");
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Coller une liste de cours</DialogTitle>
          <DialogDescription>
            Un cours par ligne, par exemple copié du programme. Les puces et numéros sont retirés ; les doublons et les cours déjà dans{" "}
            {moduleName} sont ignorés.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor={inputId}>Liste</Label>
            <Textarea
              id={inputId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={"1. Insuffisance cardiaque\n2. Hypertension artérielle\n3. Valvulopathies"}
              className="min-h-56 font-mono text-sm"
              readOnly={pending}
            />
          </div>
          <div className="grid content-start gap-2">
            <p className="text-sm font-medium" aria-live="polite">
              Aperçu : {count} cours à créer
            </p>
            {parsed.lines.length === 0 ? (
              <p className="rounded-lg border border-dashed px-3 py-8 text-center text-sm text-muted-foreground">Colle ta liste à gauche.</p>
            ) : (
              <ol className="max-h-56 divide-y overflow-y-auto rounded-lg border text-sm">
                {parsed.lines.map((line, i) => {
                  const status = STATUS[line.status];
                  return (
                    <li key={i} className="flex items-center gap-2 px-3 py-1.5">
                      <span className={cn("min-w-0 flex-1 truncate", status && "text-muted-foreground line-through")}>{line.name}</span>
                      {status && (
                        <Badge variant="secondary" className={status.className}>
                          {status.label}
                        </Badge>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {tooMany && <p className="text-xs text-destructive">{PASTE_MAX} cours maximum à la fois : coupe la liste en plusieurs fois.</p>}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => change(false)} disabled={pending}>
            Annuler
          </Button>
          <Button onClick={create} loading={pending} disabled={count === 0 || tooMany}>
            Créer {count} cours
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
