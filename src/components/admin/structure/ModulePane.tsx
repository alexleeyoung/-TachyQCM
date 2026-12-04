"use client";

import { ClipboardList, Pencil, Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  createCoursesAction,
  deleteCourseAction,
  deleteModuleAction,
  moveCourseAction,
  moveCourseToModuleAction,
  renameModuleAction,
} from "@/actions/admin/modules";
import { BlockedDelete } from "@/components/admin/kit/BlockedDelete";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { CourseRow } from "@/components/admin/structure/CourseRow";
import { InlineNameInput } from "@/components/admin/structure/InlineNameInput";
import { MergeCourseDialog } from "@/components/admin/structure/MergeCourseDialog";
import { PasteCoursesDialog } from "@/components/admin/structure/PasteCoursesDialog";
import { useAdminFacultyPath, useFaculty } from "@/components/faculty/FacultyProvider";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { COURSE_NAME_MAX, describeCounts, nameKey } from "@/lib/admin/courses";
import { applyOrder, moveItem, type MoveDirection } from "@/lib/admin/reorder";
import { plural } from "@/lib/format";
import type { AdminCourse, AdminModule } from "@/types/admin-structure";

interface ModulePaneProps {
  module: AdminModule;
  courses: AdminCourse[];
  /** Every module of the year (targets of "Déplacer vers…"). */
  modules: AdminModule[];
}

interface Blocked {
  title: string;
  reason: string;
  links?: { href: string; label: string }[];
}

/** Right pane: the module's header and its courses (add inline, paste, rename, reorder, merge, move, delete). */
export function ModulePane({ module, courses, modules }: ModulePaneProps) {
  const [optimistic, setOptimistic] = useOptimistic(courses, applyOrder<AdminCourse>);
  const [, startMove] = useTransition();
  const [renaming, setRenaming] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [renamePending, startRename] = useTransition();
  const [adding, setAdding] = useState(false);
  const [addKey, setAddKey] = useState(0);
  const [addError, setAddError] = useState<string | null>(null);
  const [addPending, startAdd] = useTransition();
  const [pasting, setPasting] = useState(false);
  const [merging, setMerging] = useState<AdminCourse | null>(null);
  const [deletingCourse, setDeletingCourse] = useState<AdminCourse | null>(null);
  const [deletingModule, setDeletingModule] = useState(false);
  const [deletePending, startDelete] = useTransition();
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const otherModules = modules.filter((m) => m.id !== module.id);
  const { slug: faculty } = useFaculty();
  const adminPath = useAdminFacultyPath();

  function renameModule(name: string) {
    startRename(async () => {
      const result = await renameModuleAction({ faculty, id: module.id, name, expectedName: module.name });
      if (!result.success) return setRenameError(result.fieldErrors?.name?.[0] ?? result.error);
      toast.success("Module renommé.");
      setRenameError(null);
      setRenaming(false);
    });
  }

  function addCourse(name: string) {
    if (courses.some((c) => nameKey(c.name) === nameKey(name))) return setAddError("Ce module a déjà un cours de ce nom.");
    startAdd(async () => {
      const result = await createCoursesAction({ faculty, moduleId: module.id, names: [name] });
      if (!result.success) return setAddError(result.fieldErrors?.["names.0"]?.[0] ?? result.error);
      setAddError(null);
      setAddKey((k) => k + 1); // next empty row, focused
    });
  }

  function moveCourse(course: AdminCourse, direction: MoveDirection) {
    startMove(async () => {
      setOptimistic(moveItem(optimistic, course.id, direction));
      const result = await moveCourseAction({ faculty, id: course.id, direction });
      if (!result.success) toast.error(result.error);
    });
  }

  function moveToModule(course: AdminCourse, moduleId: string) {
    const target = modules.find((m) => m.id === moduleId);
    startMove(async () => {
      const result = await moveCourseToModuleAction({ faculty, id: course.id, moduleId });
      if (!result.success) return void toast.error(result.error);
      toast.success(`« ${course.name} » déplacé vers ${target?.name ?? "l'autre module"}.`);
    });
  }

  function askDeleteCourse(course: AdminCourse) {
    setBlocked(null);
    const usage = describeCounts([
      [course.questionsTotal, "question"],
      [course.sessionsCount, "session"],
      [course.statsCount, "statistique d'étudiant", "statistiques d'étudiants"],
    ]);
    if (!usage) return setDeletingCourse(course);
    setBlocked({
      title: `Impossible de supprimer « ${course.name} »`,
      reason: `Il est utilisé par ${usage}. Pour corriger un doublon, fusionne-le dans un autre cours (menu ⋮ › Fusionner dans…).`,
      links: course.questionsTotal > 0 ? [{ href: adminPath(`/questions?course=${course.id}`), label: "Voir ses questions" }] : [],
    });
  }

  function askDeleteModule() {
    setBlocked(null);
    const usage = describeCounts([
      [module.coursesCount, "cours", "cours"],
      [module.examsCount, "examen"],
    ]);
    if (!usage) return setDeletingModule(true);
    setBlocked({
      title: `Impossible de supprimer « ${module.name} »`,
      reason: `Ce module contient ${usage}. Supprime ou déplace-les d'abord.`,
      links: module.examsCount > 0 ? [{ href: adminPath(`/exams?module=${module.id}`), label: "Voir ses examens" }] : [],
    });
  }

  function deleteCourse(course: AdminCourse) {
    startDelete(async () => {
      const result = await deleteCourseAction({ faculty, id: course.id });
      if (!result.success) return void toast.error(result.error);
      setDeletingCourse(null);
      if (!result.data.ok) {
        const { questions, sessions, stats } = result.data;
        return askDeleteCourse({ ...course, questionsTotal: questions, sessionsCount: sessions, statsCount: stats });
      }
      toast.success(`Cours « ${course.name} » supprimé.`);
    });
  }

  function deleteModule() {
    startDelete(async () => {
      const result = await deleteModuleAction({ faculty, id: module.id });
      if (!result.success) return void toast.error(result.error);
      setDeletingModule(false);
      if (!result.data.ok) {
        const reason = describeCounts([
          [result.data.coursesCount, "cours", "cours"],
          [result.data.examsCount, "examen"],
        ]);
        return setBlocked({ title: `Impossible de supprimer « ${module.name} »`, reason: `Ce module contient ${reason}.` });
      }
      toast.success(`Module « ${module.name} » supprimé.`);
    });
  }

  return (
    <Card className="gap-0 py-0">
      <div className="flex items-start gap-2 border-b px-4 py-3">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <InlineNameInput
              label={`Renommer ${module.name}`}
              initialValue={module.name}
              maxLength={60}
              pending={renamePending}
              error={renameError}
              onSave={renameModule}
              onCancel={() => {
                setRenaming(false);
                setRenameError(null);
              }}
            />
          ) : (
            <h2 className="text-lg font-semibold wrap-break-word" onDoubleClick={() => setRenaming(true)} title="Double-clic pour renommer">
              {module.name}
            </h2>
          )}
          <p className="text-sm text-muted-foreground">
            {module.coursesCount} cours · {plural(module.examsCount, "examen")} · {plural(module.publishedCount, "question")} publiée
            {module.publishedCount > 1 ? "s" : ""}
          </p>
        </div>
        {!renaming && (
          <Button variant="ghost" size="icon-sm" onClick={() => setRenaming(true)} aria-label={`Renommer ${module.name}`}>
            <Pencil />
          </Button>
        )}
        <RowMenu name={module.name}>
          <DropdownMenuItem onSelect={() => setRenaming(true)}>
            <Pencil /> Renommer
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={askDeleteModule}>
            <Trash2 /> Supprimer le module
          </DropdownMenuItem>
        </RowMenu>
      </div>

      {blocked && (
        <div className="border-b p-3">
          <BlockedDelete title={blocked.title} reason={blocked.reason} links={blocked.links} />
        </div>
      )}

      <div className="hidden grid-cols-[4.5rem_1fr_5rem_5rem_5rem_2.5rem] items-end gap-2 border-b bg-muted/60 px-2 py-2 text-xs font-medium text-muted-foreground md:grid">
        <span className="pl-2">Ordre</span>
        <span>Cours</span>
        <span className="text-right">Publiées</span>
        <span className="text-right">Brouillons</span>
        <span className="text-right">Examens</span>
        <span className="sr-only">Actions</span>
      </div>

      {optimistic.length === 0 && !adding ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Aucun cours dans ce module. Ajoute-les un par un ou colle une liste.</p>
      ) : (
        <ul aria-label={`Cours de ${module.name}`} className="divide-y">
          {optimistic.map((course, i) => (
            <CourseRow
              key={course.id}
              course={course}
              isFirst={i === 0}
              isLast={i === optimistic.length - 1}
              otherModules={otherModules}
              canMerge={courses.length > 1}
              onMove={(direction) => moveCourse(course, direction)}
              onMerge={() => setMerging(course)}
              onMoveToModule={(moduleId) => moveToModule(course, moduleId)}
              onDelete={() => askDeleteCourse(course)}
            />
          ))}
        </ul>
      )}

      {adding && (
        <InlineNameInput
          key={addKey}
          label="Nom du nouveau cours"
          placeholder="Nom du cours, puis Entrée"
          maxLength={COURSE_NAME_MAX}
          pending={addPending}
          error={addError}
          onSave={addCourse}
          onCancel={() => {
            setAdding(false);
            setAddError(null);
          }}
          className="border-t px-3 py-2"
        />
      )}

      <div className="flex flex-wrap gap-2 border-t px-3 py-3">
        <Button size="sm" variant="outline" onClick={() => setAdding(true)} disabled={adding}>
          <Plus /> Ajouter un cours
        </Button>
        <Button size="sm" variant="ghost" onClick={() => setPasting(true)}>
          <ClipboardList /> Coller une liste
        </Button>
      </div>

      <PasteCoursesDialog
        open={pasting}
        onOpenChange={setPasting}
        moduleId={module.id}
        moduleName={module.name}
        existing={courses.map((c) => c.name)}
      />

      <MergeCourseDialog
        key={merging?.id ?? "none"}
        source={merging}
        targets={courses.filter((c) => c.id !== merging?.id)}
        onClose={() => setMerging(null)}
      />

      <ConfirmDialog
        open={deletingCourse !== null}
        onOpenChange={(open) => !open && setDeletingCourse(null)}
        title={`Supprimer « ${deletingCourse?.name ?? ""} » ?`}
        description="Aucune question, session ou statistique n'utilise ce cours. Il disparaîtra de la liste des étudiants."
        confirmLabel="Supprimer"
        destructive
        pending={deletePending}
        onConfirm={() => deletingCourse && deleteCourse(deletingCourse)}
      />

      <ConfirmDialog
        open={deletingModule}
        onOpenChange={(open) => !open && setDeletingModule(false)}
        title={`Supprimer le module « ${module.name} » ?`}
        description="Il n'a ni cours ni examen. Il disparaîtra de la barre latérale des étudiants."
        confirmLabel="Supprimer"
        destructive
        pending={deletePending}
        onConfirm={deleteModule}
      />
    </Card>
  );
}
