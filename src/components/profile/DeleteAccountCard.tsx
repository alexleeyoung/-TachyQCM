"use client";

import { Trash2, TriangleAlert } from "lucide-react";
import { useActionState, useState } from "react";

import { deleteAccountAction, type DeleteAccountState } from "@/actions/account";
import { FormAlert } from "@/components/auth/FormAlert";
import { PasswordField } from "@/components/auth/PasswordField";
import { SubmitButton } from "@/components/shared/SubmitButton";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMediaQuery } from "@/hooks/use-media-query";
import { DELETE_WORD, STAFF_DELETE_MESSAGE, canConfirmDeletion, canDeleteOwnAccount } from "@/lib/auth/delete-account";
import { formatShortDate, plural } from "@/lib/format";
import type { AccountDeletionInfo } from "@/server/account-deletion";

const TITLE = "Supprimer ton compte ?";
const DESCRIPTION = "Cette action est définitive. Ton compte ne pourra pas être récupéré.";

/** "Supprimer mon compte" card of /settings/account: opens the confirmation (dialog, bottom sheet on phones). */
export function DeleteAccountCard({ info }: { info: AccountDeletionInfo }) {
  const [open, setOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 768px)");
  const allowed = canDeleteOwnAccount(info.role);

  return (
    <Card className="border-destructive/40">
      <CardContent className="grid gap-4">
        <div className="grid gap-1">
          <h2 className="font-semibold text-destructive">Supprimer mon compte</h2>
          <p className="text-sm text-muted-foreground text-pretty">
            Supprime ton compte <span className="font-medium break-all text-foreground">{info.email}</span> et toutes
            tes données de révision. Cette action est définitive.
          </p>
        </div>
        {allowed ? (
          <Button variant="destructive" className="h-10 w-full sm:w-auto sm:justify-self-start" onClick={() => setOpen(true)}>
            <Trash2 aria-hidden="true" /> Supprimer mon compte
          </Button>
        ) : (
          <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{STAFF_DELETE_MESSAGE}</p>
        )}
      </CardContent>

      {allowed && desktop ? (
        <AlertDialog open={open} onOpenChange={setOpen}>
          <AlertDialogContent className="data-[size=default]:sm:max-w-md">
            <AlertDialogHeader>
              <AlertDialogMedia className="bg-destructive/10 text-destructive">
                <TriangleAlert aria-hidden="true" />
              </AlertDialogMedia>
              <AlertDialogTitle>{TITLE}</AlertDialogTitle>
              <AlertDialogDescription>{DESCRIPTION}</AlertDialogDescription>
            </AlertDialogHeader>
            <DeleteAccountForm
              info={info}
              footer={(submit) => (
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                  {submit}
                </AlertDialogFooter>
              )}
            />
          </AlertDialogContent>
        </AlertDialog>
      ) : null}

      {allowed && !desktop ? (
        <Drawer open={open} onOpenChange={setOpen}>
          <DrawerContent>
            <DrawerHeader className="text-left">
              <DrawerTitle>{TITLE}</DrawerTitle>
              <DrawerDescription>{DESCRIPTION}</DrawerDescription>
            </DrawerHeader>
            <DeleteAccountForm
              info={info}
              className="max-h-[70dvh] overflow-y-auto px-4"
              footer={(submit) => (
                <DrawerFooter className="px-0 pb-[calc(1rem+env(safe-area-inset-bottom))]">
                  {submit}
                  <DrawerClose asChild>
                    <Button variant="outline" className="h-10">
                      Annuler
                    </Button>
                  </DrawerClose>
                </DrawerFooter>
              )}
            />
          </DrawerContent>
        </Drawer>
      ) : null}
    </Card>
  );
}

interface DeleteAccountFormProps {
  info: AccountDeletionInfo;
  className?: string;
  footer: (submit: React.ReactNode) => React.ReactNode;
}

/** Mounted only while the dialog is open, so it starts empty each time. */
function DeleteAccountForm({ info, className, footer }: DeleteAccountFormProps) {
  const [state, action] = useActionState(deleteAccountAction, {} as DeleteAccountState);
  const [value, setValue] = useState("");
  const ready = canConfirmDeletion(info.hasPassword, value);

  return (
    <form action={action} className={className ?? "grid gap-4"} noValidate>
      <div className="grid gap-4">
        <DeletionSummary info={info} />
        <FormAlert error={state.error} />
        {info.hasPassword ? (
          <>
            <input type="email" name="username" autoComplete="username" value={info.email} readOnly hidden />
            <PasswordField
              name="confirmation"
              label="Confirme avec ton mot de passe"
              autoComplete="current-password"
              required
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              errors={state.fieldError ? [state.fieldError] : undefined}
            />
          </>
        ) : (
          <WordField value={value} onChange={setValue} error={state.fieldError} />
        )}
      </div>
      {footer(
        <SubmitButton disabled={!ready} className="h-10 bg-danger text-danger-foreground hover:bg-danger/90">
          Supprimer définitivement
        </SubmitButton>,
      )}
    </form>
  );
}

/** D1: Google-only accounts have no password, they type SUPPRIMER. */
function WordField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor="confirmation">
        Tape <span className="font-mono font-semibold">{DELETE_WORD}</span> pour confirmer
      </Label>
      <Input
        id="confirmation"
        name="confirmation"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "confirmation-error" : undefined}
      />
      {error ? (
        <p id="confirmation-error" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function DeletionSummary({ info }: { info: AccountDeletionInfo }) {
  const { counts } = info;
  const lost = [
    plural(counts.sessions, "session"),
    plural(counts.answers, "réponse"),
    plural(counts.comments, "commentaire"),
    plural(counts.favorites, "favori"),
  ].join(", ");

  return (
    <div className="grid gap-3 text-sm">
      {info.running.length > 0 ? (
        <div className="grid gap-1 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2">
          <p className="font-medium text-destructive">Tu perdras ton accès en cours, sans remboursement :</p>
          <ul className="grid gap-0.5 text-muted-foreground">
            {info.running.map((r) => (
              <li key={r.label}>
                <span className="font-medium text-foreground">{r.label}</span> · {plural(r.daysLeft, "jour")} (jusqu&apos;au{" "}
                {formatShortDate(new Date(r.expiresAt).toISOString())})
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="text-muted-foreground text-pretty">
        <span className="font-medium text-foreground">Supprimé :</span> {lost}, tes statistiques, notes, abonnements et
        notifications.
      </p>
      <p className="text-muted-foreground text-pretty">
        <span className="font-medium text-foreground">Conservé :</span> tes paiements et reçus (obligation comptable),
        sans lien avec toi.
      </p>
    </div>
  );
}
