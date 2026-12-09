"use client";

import { UserPlus } from "lucide-react";
import { useId, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { assignExamsAction } from "@/actions/admin/team";
import { AssigneeChip } from "@/components/admin/team/AssigneeChip";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MAX_ASSIGN } from "@/lib/admin/team";
import { plural } from "@/lib/format";
import type { ExamFormOptions } from "@/types/admin-exams";
import type { ExamAssignee, TeamMemberRef } from "@/types/admin-team";

/** One exam of the dialog's list ("2024 · P2 · Externat" inside its module). */
export interface AssignableExam {
  id: string;
  moduleId: string;
  label: string;
  questions: number;
  assignee: ExamAssignee | null;
}

interface AssignExamsDialogProps {
  faculty: string;
  team: TeamMemberRef[];
  options: ExamFormOptions;
  exams: AssignableExam[];
}

/**
 * T1 "Attribuer des examens": a sub admin, a module, then its exams (the ones nobody holds
 * are ticked). An exam held by someone else moves to the chosen sub admin.
 */
export function AssignExamsDialog({ faculty, team, options, exams }: AssignExamsDialogProps) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [moduleId, setModuleId] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [pending, start] = useTransition();
  const ids = { user: useId(), module: useId() };

  const moduleExams = useMemo(() => exams.filter((e) => e.moduleId === moduleId), [exams, moduleId]);
  const modulesWithExams = new Set(exams.map((e) => e.moduleId));
  const moving = moduleExams.filter((e) => picked.has(e.id) && e.assignee && !e.assignee.doneAt && e.assignee.id !== userId).length;

  function chooseModule(id: string) {
    setModuleId(id);
    // Exams nobody holds are ticked; the others stay with their sub admin unless ticked
    setPicked(new Set(exams.filter((e) => e.moduleId === id && !e.assignee).map((e) => e.id)));
  }

  function toggle(id: string, checked: boolean) {
    setPicked((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  function reset(next: boolean) {
    setOpen(next);
    if (!next) {
      setModuleId("");
      setPicked(new Set());
    }
  }

  function submit() {
    start(async () => {
      const result = await assignExamsAction({ faculty, userId, examIds: [...picked] });
      if (!result.success) return void toast.error(result.error);
      const who = team.find((m) => m.id === userId)?.name ?? "ce sous-admin";
      toast.success(result.data.assigned === 0 ? `Ces examens étaient déjà à ${who}.` : `${plural(result.data.assigned, "examen")} attribué${result.data.assigned > 1 ? "s" : ""} à ${who}.`);
      reset(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button className="h-9" disabled={team.length === 0}>
          <UserPlus /> Attribuer des examens
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] grid-rows-[auto_auto_minmax(0,1fr)_auto] sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Attribuer des examens</DialogTitle>
          <DialogDescription>Le sous-admin les voit dans « Mes examens à saisir ». Un examen n&apos;a qu&apos;un seul responsable à la fois.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor={ids.user}>Sous-admin</Label>
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger id={ids.user} className="w-full">
                <SelectValue placeholder="Choisis" />
              </SelectTrigger>
              <SelectContent>
                {team.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor={ids.module}>Module</Label>
            <Select value={moduleId} onValueChange={chooseModule}>
              <SelectTrigger id={ids.module} className="w-full">
                <SelectValue placeholder="Choisis" />
              </SelectTrigger>
              <SelectContent>
                {options.years.map((y) => {
                  const mods = options.modules.filter((m) => m.facultyYearId === y.id && modulesWithExams.has(m.id));
                  if (mods.length === 0) return null;
                  return (
                    <SelectGroup key={y.id}>
                      <SelectLabel>{y.name}</SelectLabel>
                      {mods.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="min-h-0 overflow-y-auto rounded-xl border">
          {!moduleId ? (
            <p className="p-4 text-sm text-muted-foreground">Choisis un module pour voir ses examens.</p>
          ) : (
            <fieldset>
              <legend className="sr-only">Examens du module</legend>
              <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
                <span>{plural(picked.size, "examen")} coché{picked.size > 1 ? "s" : ""}</span>
                <span className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" className="h-7" onClick={() => setPicked(new Set(moduleExams.map((e) => e.id)))}>
                    Tout
                  </Button>
                  <Button type="button" variant="ghost" size="sm" className="h-7" onClick={() => setPicked(new Set())}>
                    Aucun
                  </Button>
                </span>
              </div>
              <ul className="divide-y">
                {moduleExams.map((exam) => {
                  const boxId = `assign-${exam.id}`;
                  return (
                    <li key={exam.id} className="flex items-center gap-3 px-3 py-2">
                      <Checkbox id={boxId} checked={picked.has(exam.id)} onCheckedChange={(v) => toggle(exam.id, v === true)} />
                      <Label htmlFor={boxId} className="min-w-0 flex-1 font-normal">
                        <span className="tabular-nums">{exam.label}</span>
                        <span className="text-xs text-muted-foreground tabular-nums"> · {plural(exam.questions, "question")}</span>
                      </Label>
                      {exam.assignee && <AssigneeChip assignee={exam.assignee} className="text-xs" />}
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          )}
        </div>

        <DialogFooter className="items-center gap-2">
          {moving > 0 && <p className="mr-auto text-xs text-amber-700 dark:text-amber-400">{plural(moving, "examen")} changera de responsable.</p>}
          <Button variant="outline" onClick={() => reset(false)}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={!userId || picked.size === 0 || picked.size > MAX_ASSIGN} loading={pending}>
            Attribuer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
