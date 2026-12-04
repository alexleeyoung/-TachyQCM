"use client";

import { Copy } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { copyStructureAction, listCopySourcesAction, planCopyStructureAction } from "@/actions/admin/faculties";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Spinner } from "@/components/shared/Spinner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { describeModulePlan } from "@/lib/admin/copy-structure";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CopyLevelPreview, CopySource } from "@/types/admin-faculties";

type Step = { kind: "choose" } | { kind: "preview"; levels: CopyLevelPreview[] };

const STATUS_CLASS = {
  new: "text-correct",
  added: "text-amber-700 dark:text-amber-400",
  nothing: "text-muted-foreground",
} as const;

/**
 * "Copier depuis une autre faculté…" (decision A2): source faculty and levels, a preview
 * computed on the server, then the copy. Modules and courses only, never exams or questions.
 */
export function CopyStructureButton() {
  const { slug: faculty, name: facultyName } = useFaculty();
  const [open, setOpen] = useState(false);
  const [sources, setSources] = useState<CopySource[] | null>(null);
  const [sourceId, setSourceId] = useState<string>("");
  const [chosen, setChosen] = useState<string[]>([]);
  const [step, setStep] = useState<Step>({ kind: "choose" });
  const [pending, startTransition] = useTransition();
  const source = sources?.find((s) => s.id === sourceId) ?? null;

  function start() {
    setOpen(true);
    setStep({ kind: "choose" });
    setChosen([]);
    startTransition(async () => {
      const result = await listCopySourcesAction({ faculty });
      if (!result.success) return void toast.error(result.error);
      setSources(result.data);
      setSourceId((current) => current || (result.data.find((s) => s.levels.some((l) => l.openHere))?.id ?? ""));
    });
  }

  function toggle(studyYearId: string) {
    setChosen((c) => (c.includes(studyYearId) ? c.filter((id) => id !== studyYearId) : [...c, studyYearId]));
  }

  function preview() {
    startTransition(async () => {
      const result = await planCopyStructureAction({ faculty, sourceFacultyId: sourceId, studyYearIds: chosen });
      if (!result.success) return void toast.error(result.error);
      setStep({ kind: "preview", levels: result.data });
    });
  }

  function copy() {
    startTransition(async () => {
      const result = await copyStructureAction({ faculty, sourceFacultyId: sourceId, studyYearIds: chosen });
      if (!result.success) return void toast.error(result.error);
      const { modules, courses } = result.data;
      toast.success(modules + courses === 0 ? "Rien à ajouter : tout existe déjà." : `${plural(modules, "module")} et ${courses} cours ajoutés.`);
      setOpen(false);
    });
  }

  const totals =
    step.kind === "preview"
      ? step.levels.reduce((t, l) => ({ modules: t.modules + l.plan.newModules, courses: t.courses + l.plan.newCourses }), { modules: 0, courses: 0 })
      : null;

  return (
    <>
      <Button variant="outline" size="sm" onClick={start}>
        <Copy /> Copier depuis une autre faculté…
      </Button>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Copier des modules et des cours</DialogTitle>
            <DialogDescription>
              Vers {facultyName}. Seuls les noms et l&apos;ordre sont copiés, jamais les examens ni les questions ; un nom qui existe déjà
              n&apos;est jamais remplacé.
            </DialogDescription>
          </DialogHeader>

          {sources === null ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner className="size-4" /> Chargement…
            </p>
          ) : step.kind === "choose" ? (
            <div className="grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="copy-source">Faculté source</Label>
                <Select
                  value={sourceId}
                  onValueChange={(id) => {
                    setSourceId(id);
                    setChosen([]);
                  }}
                >
                  <SelectTrigger id="copy-source">
                    <SelectValue placeholder="Choisis une faculté" />
                  </SelectTrigger>
                  <SelectContent>
                    {sources.map((s) => (
                      <SelectItem key={s.id} value={s.id} disabled={s.levels.length === 0}>
                        {s.name}
                        {s.levels.length === 0 && " (aucun module)"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {source && (
                <fieldset className="grid gap-2">
                  <legend className="mb-1 text-sm font-medium">Niveaux</legend>
                  {source.levels.map((level) => (
                    <label
                      key={level.studyYearId}
                      className={cn("flex items-center gap-2 text-sm", level.openHere ? "cursor-pointer" : "text-muted-foreground")}
                    >
                      <Checkbox
                        checked={chosen.includes(level.studyYearId)}
                        disabled={!level.openHere}
                        onCheckedChange={() => toggle(level.studyYearId)}
                      />
                      <span className="flex-1">{level.name}</span>
                      {!level.openHere && <span className="text-xs">Ouvre d&apos;abord cette année</span>}
                    </label>
                  ))}
                </fieldset>
              )}
            </div>
          ) : (
            <div className="grid gap-4">
              {step.levels.map((level) => (
                <section key={level.studyYearId} className="grid gap-1.5">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    {level.name}
                    <Badge variant="secondary" className="font-normal">
                      +{level.plan.newModules} module{level.plan.newModules > 1 ? "s" : ""} · +{level.plan.newCourses} cours
                    </Badge>
                  </h3>
                  <ul className="grid gap-1 text-sm">
                    {level.plan.modules.map((m) => (
                      <li key={m.name} className={STATUS_CLASS[m.status]}>
                        {describeModulePlan(m)}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          <DialogFooter>
            {step.kind === "preview" && (
              <Button variant="outline" onClick={() => setStep({ kind: "choose" })} disabled={pending}>
                Retour
              </Button>
            )}
            {step.kind === "choose" ? (
              <Button onClick={preview} loading={pending && sources !== null} disabled={!sourceId || chosen.length === 0}>
                Voir l&apos;aperçu
              </Button>
            ) : (
              <Button onClick={copy} loading={pending} disabled={totals !== null && totals.modules + totals.courses === 0}>
                {totals && totals.modules + totals.courses > 0 ? `Copier ${plural(totals.modules, "module")} et ${totals.courses} cours` : "Rien à copier"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
