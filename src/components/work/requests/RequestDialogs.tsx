"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { createContentRequestAction } from "@/actions/admin/team";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { REQUEST_NOTE_MAX } from "@/lib/admin/team";
import { PERIOD_ORDER, periodLabel, type ExamPeriod } from "@/lib/sessions/exams";
import { kindLabel, SOURCE_KINDS, type SourceKind } from "@/lib/sessions/filters";
import type { ExamFormOptions } from "@/types/admin-exams";

export interface ExamRequestPrefill {
  moduleId?: string;
  kind?: SourceKind;
  examYear?: number;
  period?: ExamPeriod;
}

function NoteField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>
        Note <span className="font-normal text-muted-foreground">(facultatif)</span>
      </Label>
      <Textarea id={id} value={value} rows={2} maxLength={REQUEST_NOTE_MAX} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function FieldError({ message }: { message: string | undefined }) {
  return message ? <p className="text-sm text-destructive">{message}</p> : null;
}

interface RequestExamDialogProps {
  faculty: string;
  options: ExamFormOptions;
  /** Null: closed. An empty cell of the coverage grid passes its exam. */
  prefill: ExamRequestPrefill | null;
  onClose: () => void;
}

/** T3 "Demander un examen": module, type, year and period of an exam an admin should create. */
export function RequestExamDialog({ faculty, options, prefill, onClose }: RequestExamDialogProps) {
  return (
    <Dialog open={prefill !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {/* Remounted per opening: the form starts from its prefill */}
        {prefill && <RequestExamForm key={JSON.stringify(prefill)} faculty={faculty} options={options} prefill={prefill} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RequestExamForm({ faculty, options, prefill, onClose }: Omit<RequestExamDialogProps, "prefill"> & { prefill: ExamRequestPrefill }) {
  const [moduleId, setModuleId] = useState(prefill.moduleId ?? "");
  const [kind, setKind] = useState<SourceKind>(prefill.kind ?? "EXTERNAT");
  const [examYear, setExamYear] = useState(prefill.examYear ? String(prefill.examYear) : "");
  const [period, setPeriod] = useState<ExamPeriod | "">(prefill.period ?? "");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();
  const ids = { module: useId(), kind: useId(), year: useId(), period: useId() };

  function submit(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const result = await createContentRequestAction({ faculty, kind: "EXAM", moduleId, examKind: kind, examYear: Number(examYear), period: period as ExamPeriod, note });
      if (!result.success) {
        const f = result.fieldErrors ?? {};
        setErrors({ moduleId: f.moduleId?.[0], examYear: f.examYear?.[0], period: f.period?.[0], form: f.moduleId || f.examYear || f.period ? undefined : result.error });
        return;
      }
      toast.success("Demande envoyée. Un admin va créer l'examen.");
      onClose();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Demander un examen</DialogTitle>
        <DialogDescription>Un admin le crée, puis tu pourras y saisir ses questions. Tu verras sa réponse sur ton accueil.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-1.5">
        <Label htmlFor={ids.module}>Module</Label>
        <Select value={moduleId} onValueChange={setModuleId}>
          <SelectTrigger id={ids.module} className="w-full" aria-invalid={errors.moduleId ? true : undefined}>
            <SelectValue placeholder="Choisis un module" />
          </SelectTrigger>
          <SelectContent>
            {options.years.map((y) => {
              const mods = options.modules.filter((m) => m.facultyYearId === y.id);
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
        <FieldError message={errors.moduleId} />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 grid gap-1.5 sm:col-span-1">
          <Label htmlFor={ids.kind}>Type</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as SourceKind)}>
            <SelectTrigger id={ids.kind} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCE_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {kindLabel(k)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.year}>Année</Label>
          <Input
            id={ids.year}
            inputMode="numeric"
            value={examYear}
            onChange={(e) => setExamYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
            placeholder="2024"
            aria-invalid={errors.examYear ? true : undefined}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={ids.period}>Période</Label>
          <Select value={period} onValueChange={(v) => setPeriod(v as ExamPeriod)}>
            <SelectTrigger id={ids.period} className="w-full" aria-invalid={errors.period ? true : undefined}>
              <SelectValue placeholder="P1…" />
            </SelectTrigger>
            <SelectContent>
              {PERIOD_ORDER.map((p) => (
                <SelectItem key={p} value={p}>
                  {periodLabel(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <FieldError message={errors.examYear ?? errors.period} />

      <NoteField value={note} onChange={setNote} placeholder="J'ai le sujet en PDF, 40 questions dont 2 cas cliniques…" />
      <FieldError message={errors.form} />

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" loading={pending} disabled={!moduleId || !examYear || !period}>
          Envoyer la demande
        </Button>
      </DialogFooter>
    </form>
  );
}

interface RequestCourseDialogProps {
  faculty: string;
  moduleId: string;
  moduleName: string;
  /** Null: closed; else the name typed in the course search. */
  name: string | null;
  onClose: () => void;
}

/** T3 "Demander un cours": a course missing from the exam's module. */
export function RequestCourseDialog({ faculty, moduleId, moduleName, name, onClose }: RequestCourseDialogProps) {
  return (
    <Dialog open={name !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        {name !== null && <RequestCourseForm key={name} faculty={faculty} moduleId={moduleId} moduleName={moduleName} initialName={name} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function RequestCourseForm({ faculty, moduleId, moduleName, initialName, onClose }: Omit<RequestCourseDialogProps, "name"> & { initialName: string }) {
  const [courseName, setCourseName] = useState(initialName);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nameId = useId();

  function submit(event: React.FormEvent) {
    event.preventDefault();
    start(async () => {
      const result = await createContentRequestAction({ faculty, kind: "COURSE", moduleId, courseName, note });
      if (!result.success) return setError(result.fieldErrors?.courseName?.[0] ?? result.error);
      toast.success("Demande envoyée. En attendant, choisis le cours le plus proche.");
      onClose();
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Demander un cours</DialogTitle>
        <DialogDescription>Un admin l&apos;ajoute à {moduleName}. Tu pourras ensuite y rattacher tes questions.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor={nameId}>Nom du cours</Label>
        <Input id={nameId} value={courseName} maxLength={120} onChange={(e) => setCourseName(e.target.value)} aria-invalid={error ? true : undefined} />
      </div>
      <NoteField value={note} onChange={setNote} placeholder="Tombé en 2023 et 2024, absent de la liste…" />
      <FieldError message={error ?? undefined} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" loading={pending} disabled={courseName.trim().length < 2}>
          Envoyer la demande
        </Button>
      </DialogFooter>
    </form>
  );
}
