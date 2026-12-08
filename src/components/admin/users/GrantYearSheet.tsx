"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { grantSubscriptionAction } from "@/actions/admin/users";
import { FormSheet } from "@/components/admin/kit/FormSheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/lib/auth/validation";
import { formatShortDate } from "@/lib/format";
import type { GrantDuration } from "@/lib/validations/admin/users";
import type { GrantFaculty } from "@/types/admin-users";

interface GrantYearSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: string;
  faculties: GrantFaculty[];
}

const DURATIONS: { value: GrantDuration; label: string }[] = [
  { value: "year", label: "1 an" },
  { value: "month", label: "1 mois" },
  { value: "until", label: "Jusqu'au…" },
];

/**
 * "Offrir une année" (ADMIN_GRANT): a faculty, then a level open there, a length and a reason
 * (kept in the audit log). A level still running is extended from its current expiry.
 */
export function GrantYearSheet({ open, onOpenChange, userId, faculties }: GrantYearSheetProps) {
  const [facultyId, setFacultyId] = useState(faculties.length === 1 ? faculties[0].id : "");
  const [yearId, setYearId] = useState("");
  const [duration, setDuration] = useState<GrantDuration>("year");
  const [until, setUntil] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = { faculty: useId(), year: useId(), until: useId(), reason: useId() };

  const faculty = faculties.find((f) => f.id === facultyId) ?? null;
  const year = faculty?.years.find((y) => y.id === yearId) ?? null;
  const dirty = facultyId !== "" || reason !== "" || until !== "";

  function close(next: boolean) {
    onOpenChange(next);
    if (!next) {
      setYearId("");
      setDuration("year");
      setUntil("");
      setReason("");
      setErrors({});
      setError(null);
    }
  }

  function submit() {
    startTransition(async () => {
      const result = await grantSubscriptionAction({
        userId,
        facultyYearId: yearId,
        duration,
        until: duration === "until" ? until : undefined,
        reason,
      });
      if (!result.success) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors ? null : result.error);
        return;
      }
      toast.success(`${result.data.label} offert jusqu'au ${formatShortDate(result.data.expiresAt)}.`);
      close(false);
    });
  }

  return (
    <FormSheet
      open={open}
      onOpenChange={close}
      title="Offrir une période"
      description="Support ou compensation : l'accès s'ajoute à la fin de la période en cours, sans perdre de jours."
      submitLabel="Offrir"
      pending={pending}
      dirty={dirty}
      onSubmit={submit}
    >
      <div className="grid gap-2">
        <Label htmlFor={ids.faculty}>Faculté</Label>
        <Select
          value={facultyId}
          onValueChange={(v) => {
            setFacultyId(v);
            setYearId("");
          }}
        >
          <SelectTrigger id={ids.faculty} className="w-full">
            <SelectValue placeholder="Choisir une faculté" />
          </SelectTrigger>
          <SelectContent>
            {faculties.map((f) => (
              <SelectItem key={f.id} value={f.id}>
                {f.hidden ? `${f.name} (masquée)` : f.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {faculty && (
        <div className="grid gap-2">
          <Label htmlFor={ids.year}>Niveau</Label>
          <Select value={yearId} onValueChange={setYearId}>
            <SelectTrigger id={ids.year} className="w-full" aria-invalid={errors.facultyYearId ? true : undefined}>
              <SelectValue placeholder="Choisir un niveau" />
            </SelectTrigger>
            <SelectContent>
              {faculty.years.map((y) => (
                <SelectItem key={y.id} value={y.id}>
                  {y.hidden ? `${y.label} (masquée)` : y.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {errors.facultyYearId && <p className="text-sm text-destructive">{errors.facultyYearId[0]}</p>}
          {year?.coverageEnd && (
            <p className="text-sm text-muted-foreground">Déjà couvert jusqu&apos;au {formatShortDate(year.coverageEnd)} : la nouvelle période commencera à cette date.</p>
          )}
          {year?.unlocksAllYears && <p className="text-sm text-muted-foreground">Le Résidanat ouvre aussi les 6 années de {faculty.name}.</p>}
        </div>
      )}

      {(faculty?.hidden || year?.hidden) && (
        <Alert>
          <AlertDescription>
            {faculty?.hidden ? `${faculty.name} est masquée` : "Ce niveau est masqué"} : l&apos;étudiant y aura accès, mais rien n&apos;y est vendu pour
            l&apos;instant.
          </AlertDescription>
        </Alert>
      )}

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Durée</legend>
        <RadioGroup value={duration} onValueChange={(v) => setDuration(v as GrantDuration)} className="flex flex-wrap gap-2">
          {DURATIONS.map((d) => (
            <Label key={d.value} className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 font-normal has-data-[state=checked]:border-primary">
              <RadioGroupItem value={d.value} />
              {d.label}
            </Label>
          ))}
        </RadioGroup>
        {duration === "until" && (
          <div className="grid gap-1">
            <Label htmlFor={ids.until} className="text-xs font-normal text-muted-foreground">
              Dernier jour inclus
            </Label>
            <Input id={ids.until} type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="w-48" aria-invalid={errors.until ? true : undefined} />
            {errors.until && <p className="text-sm text-destructive">{errors.until[0]}</p>}
          </div>
        )}
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor={ids.reason}>Raison</Label>
        <Textarea
          id={ids.reason}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Compensation bug du 03/12"
          maxLength={300}
          rows={2}
          aria-invalid={errors.reason ? true : undefined}
        />
        {errors.reason ? (
          <p className="text-sm text-destructive">{errors.reason[0]}</p>
        ) : (
          <p className="text-xs text-muted-foreground">Gardée dans le journal d&apos;audit et visible sur cette page.</p>
        )}
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </FormSheet>
  );
}
