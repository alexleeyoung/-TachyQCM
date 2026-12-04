"use client";

import { Pencil, TriangleAlert } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { moveLevelAction, updateLevelAction } from "@/actions/admin/structure";
import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { ReorderButtons, RowMenu } from "@/components/admin/kit/RowControls";
import { UnlocksAllTag } from "@/components/admin/structure/StudyYearsTable";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { applyOrder, moveItem, type MoveDirection } from "@/lib/admin/reorder";
import { fieldErrorsOf, type FieldErrors } from "@/lib/auth/validation";
import { plural } from "@/lib/format";
import { levelFieldsSchema, type LevelFields } from "@/lib/validations/admin/structure";
import type { AdminLevel } from "@/types/admin-faculties";

/** "Niveaux" tab: the 7 global levels (order, name, slug), shared by every faculty. No create / delete. */
export function LevelsTable({ levels }: { levels: AdminLevel[] }) {
  const [optimistic, setOptimistic] = useOptimistic(levels, applyOrder<AdminLevel>);
  const [, startTransition] = useTransition();
  const [editing, setEditing] = useState<AdminLevel | null>(null);

  function move(level: AdminLevel, direction: MoveDirection) {
    startTransition(async () => {
      setOptimistic(moveItem(optimistic, level.id, direction));
      const result = await moveLevelAction({ id: level.id, direction });
      if (!result.success) toast.error(result.error);
    });
  }

  const reorder = (level: AdminLevel) => {
    const index = optimistic.indexOf(level);
    return <ReorderButtons name={level.name} isFirst={index === 0} isLast={index === optimistic.length - 1} onMove={(d) => move(level, d)} />;
  };

  const columns: Column<AdminLevel>[] = [
    { key: "order", header: "Ordre", className: "w-20", cell: reorder },
    {
      key: "name",
      header: "Niveau",
      cell: (l) => (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium">{l.name}</span>
          {l.unlocksAllYears && <UnlocksAllTag />}
        </div>
      ),
    },
    { key: "slug", header: "Slug", cell: (l) => <code className="text-xs text-muted-foreground">{l.slug}</code> },
    { key: "faculties", header: "Facultés", numeric: true, cell: (l) => l.facultiesCount },
  ];

  return (
    <>
      <DataTable
        label="Niveaux"
        columns={columns}
        rows={optimistic}
        getRowId={(l) => l.id}
        mobileCard={(l) => ({
          leading: reorder(l),
          title: l.name,
          meta: [`${l.slug} · ouvert dans ${plural(l.facultiesCount, "faculté")}${l.unlocksAllYears ? " · débloque tout" : ""}`],
        })}
        rowActions={(l) => (
          <RowMenu name={l.name}>
            <DropdownMenuItem onSelect={() => setEditing(l)}>
              <Pencil /> Modifier
            </DropdownMenuItem>
          </RowMenu>
        )}
      />
      <p className="text-xs text-muted-foreground">
        Les 7 niveaux sont fixes : en ajouter ou en supprimer un passe par une migration. Leur prix se règle dans chaque faculté
        (Structure › Années).
      </p>
      {editing && <LevelSheet key={editing.id} level={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function LevelSheet({ level, onClose }: { level: AdminLevel; onClose: () => void }) {
  const expected: LevelFields = { name: level.name, slug: level.slug };
  const [values, setValues] = useState(expected);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(true);
  const dirty = values.name !== expected.name || values.slug !== expected.slug;

  function close() {
    setOpen(false);
    onClose();
  }

  function submit() {
    const parsed = levelFieldsSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrorsOf(parsed.error));
    setErrors({});
    startTransition(async () => {
      const result = await updateLevelAction({ id: level.id, values: parsed.data, expected });
      if (!result.success) return void toast.error(result.error);
      toast.success(`${parsed.data.name} enregistré.`);
      close();
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={(next) => !next && close()}
      title={`Modifier ${level.name}`}
      description={`Commun à toutes les facultés · ouvert dans ${plural(level.facultiesCount, "faculté")}`}
      submitLabel="Enregistrer"
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <Field data-invalid={errors.name ? true : undefined}>
        <FieldLabel htmlFor="level-name">Nom</FieldLabel>
        <Input id="level-name" value={values.name} maxLength={60} onChange={(e) => setValues({ ...values, name: e.target.value })} />
        <FieldError>{errors.name?.[0]}</FieldError>
      </Field>
      <Field data-invalid={errors.slug ? true : undefined}>
        <FieldLabel htmlFor="level-slug">Slug</FieldLabel>
        <Input id="level-slug" value={values.slug} maxLength={20} onChange={(e) => setValues({ ...values, slug: e.target.value })} />
        <FieldDescription className="text-xs">Utilisé dans les liens (?year=3a). Lettres minuscules, chiffres et tirets.</FieldDescription>
        <FieldError>{errors.slug?.[0]}</FieldError>
      </Field>
      {values.slug.trim() !== expected.slug && (
        <Alert className="border-amber-500/40 bg-amber-500/5">
          <TriangleAlert className="text-amber-600" aria-hidden="true" />
          <AlertDescription>Les liens déjà partagés avec l&apos;ancien slug ne choisiront plus ce niveau.</AlertDescription>
        </Alert>
      )}
    </FormSheet>
  );
}
