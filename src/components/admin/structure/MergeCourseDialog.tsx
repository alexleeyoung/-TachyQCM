"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { mergeCoursesAction } from "@/actions/admin/modules";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeCounts } from "@/lib/admin/courses";
import type { AdminCourse } from "@/types/admin-structure";

interface MergeCourseDialogProps {
  /** The course merged away (deleted at the end). */
  source: AdminCourse | null;
  /** The other courses of its module. */
  targets: AdminCourse[];
  onClose: () => void;
}

/** "Fusionner dans…": everything of `source` moves to the chosen course, then `source` is deleted. Name typed to confirm. */
export function MergeCourseDialog({ source, targets, onClose }: MergeCourseDialogProps) {
  const [targetId, setTargetId] = useState("");
  const [typed, setTyped] = useState("");
  const [pending, startTransition] = useTransition();
  const selectId = useId();
  const inputId = useId();
  const target = targets.find((t) => t.id === targetId);
  const ready = target !== undefined && source !== null && typed.trim() === source.name;
  const { slug: faculty } = useFaculty();

  function change(open: boolean) {
    if (pending || open) return;
    setTargetId("");
    setTyped("");
    onClose();
  }

  function merge() {
    if (!ready) return;
    startTransition(async () => {
      const result = await mergeCoursesAction({ faculty, sourceId: source.id, targetId: target.id });
      if (!result.success) return void toast.error(result.error);
      const moved = describeCounts([
        [result.data.questions, "question"],
        [result.data.sessions, "session"],
        [result.data.stats, "statistique"],
      ]);
      toast.success(`« ${source.name} » fusionné dans « ${target.name} »${moved ? ` (${moved})` : ""}.`);
      change(false);
    });
  }

  const moving = source
    ? describeCounts([
        [source.questionsTotal, "question"],
        [source.sessionsCount, "session"],
        [source.statsCount, "statistique d'étudiant", "statistiques d'étudiants"],
      ])
    : "";
  const movingCount = source ? source.questionsTotal + source.sessionsCount + source.statsCount : 0;

  return (
    <AlertDialog open={source !== null} onOpenChange={change}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Fusionner « {source?.name} » dans…</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="grid gap-2 text-sm text-muted-foreground">
              <p>
                {moving ? `${moving} ${movingCount === 1 ? "sera déplacée" : "seront déplacées"}` : "Rien n'est rattaché à ce cours"} vers le
                cours choisi, puis « {source?.name} » sera
                supprimé. Les statistiques d&apos;un même étudiant sont additionnées.
              </p>
              <p>Cette opération ne peut pas être annulée.</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={selectId}>Cours qui reste</Label>
            <Select value={targetId} onValueChange={setTargetId} disabled={pending}>
              <SelectTrigger id={selectId} className="w-full">
                <SelectValue placeholder="Choisis un cours du même module" />
              </SelectTrigger>
              <SelectContent>
                {targets.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor={inputId}>
              Tape <span className="font-mono font-semibold">{source?.name}</span> pour confirmer
            </Label>
            <Input id={inputId} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" readOnly={pending} />
          </div>
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Annuler</AlertDialogCancel>
          <Button variant="destructive" loading={pending} disabled={!ready} onClick={merge}>
            Fusionner
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
