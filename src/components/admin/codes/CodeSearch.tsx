"use client";

import Link from "next/link";
import { KeyRound, Search } from "lucide-react";
import { useId, useState, useTransition } from "react";

import { findCodeAction } from "@/actions/admin/codes";
import { CopyButton } from "@/components/admin/kit/CopyButton";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CODE_BADGE, NO_LABEL_NAME, batchPath, lastDayText } from "@/lib/admin/codes";
import { userPath } from "@/lib/admin/users";
import { formatDateTime, formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { CodeLookup, CodeSearchResult } from "@/types/admin-codes";

/** Why a student's code is refused, in support words. */
function statusHint(lookup: CodeLookup): string {
  switch (lookup.status) {
    case "available":
      return `Ce code est valable : l'étudiant peut l'activer jusqu'au ${lastDayText(lookup.validUntil)} inclus (email vérifié nécessaire).`;
    case "used":
      return "Ce code a déjà été activé : il ne peut servir qu'une fois.";
    case "expired":
      return `Ce code a expiré le ${lastDayText(lookup.validUntil)}. Prolonge son lot pour le rendre valable.`;
    case "revoked":
      return "Ce code a été révoqué avec les codes non utilisés de son lot.";
  }
}

/**
 * Support search ("mon code ne marche pas"): any code of any faculty, its status, who
 * activated it, when, and the subscription it created.
 */
export function CodeSearch({ className }: { className?: string }) {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<CodeSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputId = useId();

  function search(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const found = await findCodeAction({ code });
      if (!found.success) {
        setResult(null);
        return setError(found.fieldErrors?.code?.[0] ?? found.error);
      }
      setError(null);
      setResult(found.data);
    });
  }

  return (
    <div className={cn("grid gap-3", className)}>
      <form onSubmit={search} className="flex gap-2" role="search">
        <label htmlFor={inputId} className="sr-only">
          Rechercher un code
        </label>
        <div className="relative min-w-0 flex-1">
          <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            id={inputId}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="TQ-ORA-7K2P-9XWD"
            autoComplete="off"
            spellCheck={false}
            maxLength={40}
            className="h-9 rounded-lg bg-card pl-9 font-mono uppercase placeholder:normal-case"
          />
        </div>
        <Button type="submit" variant="outline" className="h-9" loading={pending} disabled={code.trim() === ""}>
          <Search /> Chercher
        </Button>
      </form>

      <div aria-live="polite">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {result && !result.found && (
          <p className="rounded-xl border border-dashed p-3 text-sm text-muted-foreground">
            {result.reason === "format"
              ? "Ce n'est pas un code TachyQCM : le format est TQ-XXX-XXXX-XXXX (ou TQ-XXXX-XXXX pour les anciens)."
              : `Aucun code ne correspond${result.facultyName ? ` (le préfixe indique ${result.facultyName})` : ""}. Vérifie les caractères : les codes n'ont ni 0, ni O, ni 1, ni I, ni L.`}
          </p>
        )}
        {result?.found && <LookupCard lookup={result.lookup} />}
      </div>
    </div>
  );
}

function LookupCard({ lookup }: { lookup: CodeLookup }) {
  const deletedAccount = lookup.usedAt !== null && lookup.usedBy === null;
  return (
    <div className="grid gap-3 rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-base font-semibold">{lookup.code}</span>
        <CopyButton value={lookup.code} label="le code" />
        <StatusBadge status={CODE_BADGE[lookup.status]} />
        {lookup.format === "old" && <Badge variant="outline">Ancien format</Badge>}
      </div>
      <p className="text-muted-foreground">{statusHint(lookup)}</p>
      <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <Item term="Niveau">{lookup.yearLabel}</Item>
        <Item term="Lot">
          <Link href={batchPath(lookup.faculty.slug, lookup.batchLabel)} className="underline-offset-4 hover:underline">
            {lookup.batchLabel ?? NO_LABEL_NAME}
          </Link>
        </Item>
        <Item term="Valable jusqu'au">{lastDayText(lookup.validUntil)}</Item>
        <Item term="Créé le">{formatShortDate(lookup.createdAt)}</Item>
        {lookup.usedAt && (
          <>
            <Item term="Activé par">
              {deletedAccount ? (
                <span className="text-muted-foreground">Compte supprimé</span>
              ) : (
                <span className="flex min-w-0 items-center gap-1">
                  <Link href={userPath(lookup.usedBy!.id)} className="truncate underline-offset-4 hover:underline">
                    {lookup.usedBy!.name ? `${lookup.usedBy!.name} · ` : ""}
                    {lookup.usedBy!.email}
                  </Link>
                  <CopyButton value={lookup.usedBy!.email} label="l'email" />
                </span>
              )}
            </Item>
            <Item term="Activé le">{formatDateTime(lookup.usedAt)}</Item>
            <Item term="Abonnement créé">
              {lookup.subscription
                ? `Du ${formatShortDate(lookup.subscription.startsAt)} au ${formatShortDate(lookup.subscription.expiresAt)}`
                : "Aucun (supprimé avec le compte)"}
            </Item>
          </>
        )}
      </dl>
    </div>
  );
}

function Item({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <dt className="text-xs text-muted-foreground">{term}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}
