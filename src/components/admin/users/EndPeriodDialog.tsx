"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { endSubscriptionAction } from "@/actions/admin/users";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/lib/auth/validation";
import { formatShortDate } from "@/lib/format";
import type { PeriodRow } from "@/types/admin-users";

/**
 * "Terminer" / "Raccourcir" a period: now, or a new last day before the current one. Only the
 * end date moves (the row stays: it may point to a payment). The parent remounts it per period.
 */
export function EndPeriodDialog({ period, onClose }: { period: PeriodRow; onClose: () => void }) {
  const [when, setWhen] = useState<"now" | "day">("now");
  const [day, setDay] = useState("");
  const [reason, setReason] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = { day: useId(), reason: useId() };
  // A free trial only ends now (free-trial part 3; the service refuses a later day too)
  const trial = period.origin.kind === "trial";

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await endSubscriptionAction({
        subscriptionId: period.id,
        when,
        day: when === "day" ? day : undefined,
        reason,
        expectedExpiresAt: period.expiresAt,
      });
      if (!result.success) {
        setErrors(result.fieldErrors ?? {});
        setError(result.fieldErrors ? null : result.error);
        return;
      }
      toast.success(trial ? `${result.data.label} : essai terminé.` : when === "now" ? `${result.data.label} : accès terminé.` : `${result.data.label} : se termine le ${formatShortDate(result.data.expiresAt)}.`);
      onClose();
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !pending && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} className="grid gap-5">
          <DialogHeader>
            <DialogTitle>{trial ? `Terminer l'essai gratuit · ${period.label}` : `Terminer ${period.label}`}</DialogTitle>
            <DialogDescription>
              {trial ? (
                <>
                  Essai du {formatShortDate(period.startsAt)} au {formatShortDate(period.expiresAt)}. L&apos;accès s&apos;arrête maintenant ; l&apos;étudiant garde
                  ses sessions et ses réponses, et ne pourra pas commencer un autre essai.
                </>
              ) : (
                <>
                  Période du {formatShortDate(period.startsAt)} au {formatShortDate(period.expiresAt)}. Les sessions de ce niveau se verrouillent à la fin ; le
                  paiement, le reçu ou le code restent dans l&apos;historique.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {!trial && (
          <RadioGroup value={when} onValueChange={(v) => setWhen(v as "now" | "day")} className="grid gap-2">
            <Label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-data-[state=checked]:border-primary">
              <RadioGroupItem value="now" /> Terminer maintenant
            </Label>
            <Label className="flex cursor-pointer flex-wrap items-center gap-3 rounded-lg border p-3 font-normal has-data-[state=checked]:border-primary">
              <RadioGroupItem value="day" /> Raccourcir : dernier jour le
              {when === "day" && (
                <Input
                  id={ids.day}
                  type="date"
                  value={day}
                  onChange={(e) => setDay(e.target.value)}
                  className="h-8 w-40"
                  aria-label="Dernier jour inclus"
                  aria-invalid={errors.day ? true : undefined}
                />
              )}
            </Label>
            {errors.day && <p className="text-sm text-destructive">{errors.day[0]}</p>}
          </RadioGroup>
          )}

          <div className="grid gap-2">
            <Label htmlFor={ids.reason}>Raison</Label>
            <Textarea
              id={ids.reason}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={trial ? "Mauvaise année choisie, compte partagé…" : "Remboursé le 05/12"}
              maxLength={300}
              rows={2}
              aria-invalid={errors.reason ? true : undefined}
            />
            {errors.reason && <p className="text-sm text-destructive">{errors.reason[0]}</p>}
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
              Annuler
            </Button>
            <Button type="submit" variant="destructive" loading={pending}>
              {trial ? "Terminer l'essai" : when === "now" ? "Terminer maintenant" : "Raccourcir"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
