"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { bulkChangeCourseAction } from "@/actions/admin/question-bank";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { plural } from "@/lib/format";
import type { BankOptions } from "@/types/admin-question-bank";

interface ChangeCourseDialogProps {
  ids: string[];
  /** Courses of the module every chosen question is in (the server checks it again). */
  courses: BankOptions["courses"];
  onClose: () => void;
  onDone: () => void;
}

/** "Changer de cours": one course of the questions' module for all of them. */
export function ChangeCourseDialog({ ids, courses, onClose, onDone }: ChangeCourseDialogProps) {
  const { slug: faculty } = useFaculty();
  const [courseId, setCourseId] = useState("");
  const [pending, startTransition] = useTransition();
  const selectId = useId();

  function save() {
    startTransition(async () => {
      const result = await bulkChangeCourseAction({ faculty, ids, courseId });
      if (!result.success) return void toast.error(result.error);
      const { changed } = result.data;
      toast.success(changed === 0 ? "Elles étaient déjà dans ce cours." : `${plural(changed, "question")} ${changed > 1 ? "déplacées" : "déplacée"}.`);
      onDone();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Changer de cours</DialogTitle>
          <DialogDescription>
            {plural(ids.length, "question")} · seuls les cours de leur module sont proposés.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor={selectId}>Nouveau cours</Label>
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger id={selectId} className="w-full">
              <SelectValue placeholder="Choisis un cours" />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Annuler
          </Button>
          <Button onClick={save} disabled={!courseId} loading={pending}>
            Déplacer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
