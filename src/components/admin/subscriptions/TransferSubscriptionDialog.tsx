"use client";

import { ArrowRightLeft, Search } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";

import { findTransferStudentAction, previewTransferAction, transferSubscriptionAction } from "@/actions/admin/subscriptions";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatShortDate } from "@/lib/format";
import type { TransferPreview, TransferSearchResult, TransferableSubscription } from "@/types/admin-subscriptions";

const subscriptionText = (s: TransferableSubscription) =>
  s.upcoming ? `${s.label}, commence le ${formatShortDate(s.startsAt)}` : `${s.label}, expire le ${formatShortDate(s.expiresAt)}`;

interface TransferSubscriptionDialogProps {
  /**
   * From the user page (admin part 11): the student and the subscription are already known,
   * so the email step is skipped. The parent opens it (`open` / `onOpenChange`) and remounts
   * it with a `key` per subscription.
   */
  preset?: { result: TransferSearchResult; subscriptionId: string };
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

/**
 * "Transférer un abonnement" (I5): a student changed university. Search by email, pick a
 * running or upcoming subscription, pick the target faculty (the same level must be open
 * there), confirm with the days kept.
 */
export function TransferSubscriptionDialog({ preset, open: controlledOpen, onOpenChange }: TransferSubscriptionDialogProps = {}) {
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : ownOpen;
  const setOpen = (next: boolean) => (controlled ? onOpenChange?.(next) : setOwnOpen(next));
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<TransferSearchResult | null>(preset?.result ?? null);
  const [subscriptionId, setSubscriptionId] = useState(preset?.subscriptionId ?? "");
  const [targetId, setTargetId] = useState("");
  const [preview, setPreview] = useState<TransferPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();
  const [previewing, startPreview] = useTransition();
  const [transferring, startTransfer] = useTransition();
  const emailId = useId();

  const student = result?.student ?? null;
  const subscription = student?.subscriptions.find((s) => s.id === subscriptionId) ?? null;
  const targets = result?.faculties.filter((f) => f.id !== subscription?.facultyId) ?? [];

  function reset() {
    setEmail("");
    setResult(preset?.result ?? null);
    setSubscriptionId(preset?.subscriptionId ?? "");
    setTargetId("");
    setPreview(null);
    setError(null);
  }

  function search(event: React.FormEvent) {
    event.preventDefault();
    startSearch(async () => {
      const found = await findTransferStudentAction({ email });
      setSubscriptionId("");
      setTargetId("");
      setPreview(null);
      if (!found.success) {
        setResult(null);
        setError(found.fieldErrors?.email?.[0] ?? found.error);
        return;
      }
      setResult(found.data);
      setError(null);
      const subs = found.data.student?.subscriptions ?? [];
      if (subs.length === 1) setSubscriptionId(subs[0].id);
    });
  }

  function choose(nextSubscription: string, nextTarget: string) {
    setSubscriptionId(nextSubscription);
    setTargetId(nextTarget);
    setPreview(null);
    setError(null);
    if (!nextSubscription || !nextTarget) return;
    startPreview(async () => {
      const res = await previewTransferAction({ subscriptionId: nextSubscription, targetFacultyId: nextTarget });
      if (res.success) setPreview(res.data);
      else setError(res.error);
    });
  }

  function transfer() {
    if (!preview) return;
    startTransfer(async () => {
      const res = await transferSubscriptionAction({ subscriptionId, targetFacultyId: targetId, expectedExpiresAt: preview.expectedExpiresAt });
      if (!res.success) {
        setError(res.error);
        return;
      }
      toast.success(`Abonnement transféré : ${res.data.toLabel}, ${res.data.daysKept} jours gardés.`);
      setOpen(false);
      reset();
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (transferring) return;
        setOpen(next);
        if (!next) reset();
      }}
    >
      {!controlled && (
        <DialogTrigger asChild>
          <Button variant="outline">
            <ArrowRightLeft /> Transférer un abonnement
          </Button>
        </DialogTrigger>
      )}
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Transférer un abonnement</DialogTitle>
          <DialogDescription>Un étudiant a changé de faculté : son abonnement passe au même niveau ailleurs, sans perdre de jours.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-5">
          {preset ? (
            <p className="text-sm">
              <span className="text-muted-foreground">Étudiant : </span>
              <span className="font-medium">{preset.result.student?.name ?? preset.result.student?.email}</span>
            </p>
          ) : (
          <form onSubmit={search} className="grid gap-2">
            <Label htmlFor={emailId}>1. Email de l&apos;étudiant</Label>
            <div className="flex gap-2">
              <Input
                id={emailId}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="etudiant@exemple.com"
                autoComplete="off"
                className="min-w-0 flex-1"
                required
              />
              <Button type="submit" variant="secondary" loading={searching} disabled={email.trim() === ""}>
                <Search /> Chercher
              </Button>
            </div>
            {result && !student && <p className="text-sm text-muted-foreground">Aucun compte avec cet email.</p>}
            {student && student.subscriptions.length === 0 && (
              <p className="text-sm text-muted-foreground">Aucun abonnement en cours ou à venir pour {student.name ?? student.email}.</p>
            )}
          </form>
          )}

          {student && student.subscriptions.length > 0 && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-sm font-medium">2. Abonnement à transférer</legend>
              <RadioGroup value={subscriptionId} onValueChange={(value) => choose(value, targetId === value ? "" : targetId)}>
                {student.subscriptions.map((s) => (
                  <Label key={s.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-data-[state=checked]:border-primary">
                    <RadioGroupItem value={s.id} />
                    {subscriptionText(s)}
                  </Label>
                ))}
              </RadioGroup>
            </fieldset>
          )}

          {subscription && (
            <div className="grid gap-2">
              <Label>3. Nouvelle faculté</Label>
              <Select
                value={targetId}
                onValueChange={(value) => choose(subscriptionId, value === subscription.facultyId ? "" : value)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Choisir une faculté" />
                </SelectTrigger>
                <SelectContent>
                  {targets.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {previewing && <p className="text-sm text-muted-foreground" role="status">Calcul des jours…</p>}
          {preview && subscription && (
            <div className="grid gap-1 rounded-lg border bg-muted/40 p-3 text-sm" role="status">
              <p className="font-medium">
                Le compte gardera {preview.daysKept} jour{preview.daysKept > 1 ? "s" : ""} en {preview.toLabel}.
              </p>
              <p className="text-muted-foreground">
                {subscription.upcoming
                  ? `La période à venir en ${preview.fromLabel} ne commencera pas.`
                  : `L'accès à ${preview.fromLabel} s'arrête maintenant.`}{" "}
                Fin du nouvel accès : {formatShortDate(preview.newExpiresAt)}.
              </p>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button onClick={transfer} loading={transferring} disabled={!preview || previewing}>
            Transférer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
