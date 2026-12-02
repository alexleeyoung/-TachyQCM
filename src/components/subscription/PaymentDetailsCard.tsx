"use client";

import { Landmark } from "lucide-react";

import { CopyButton } from "@/components/subscription/CopyButton";
import { Badge } from "@/components/ui/badge";
import { PAYMENT_DETAILS } from "@/lib/constants/payment";

/** "0079 9999 0000 …": long numbers in groups of 4 so they wrap instead of overflowing. */
function groupDigits(value: string): string {
  return value.replace(/(\d{4})(?=\d)/g, "$1 ");
}

/** Where to pay, styled like a bank card, with a copy button per value. */
export function PaymentDetailsCard() {
  const rows = [
    { label: "CCP", value: `${PAYMENT_DETAILS.ccpNumber} clé ${PAYMENT_DETAILS.ccpKey}`, copy: `${PAYMENT_DETAILS.ccpNumber}${PAYMENT_DETAILS.ccpKey}` },
    { label: "RIP (BaridiMob)", value: groupDigits(PAYMENT_DETAILS.rip), copy: PAYMENT_DETAILS.rip },
  ];

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/90 to-primary p-4 text-primary-foreground shadow-card dark:from-primary/70 dark:to-primary/50">
      <div className="pointer-events-none absolute -right-10 -bottom-12 size-36 rounded-full bg-white/10" aria-hidden="true" />
      <div className="relative flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Landmark className="size-5" aria-hidden="true" />
          <p className="text-sm font-semibold">Où payer</p>
        </div>
        {PAYMENT_DETAILS.isExample && (
          <Badge variant="secondary" className="bg-white/20 text-primary-foreground">
            Exemple
          </Badge>
        )}
      </div>
      <p className="relative mt-3 text-xs opacity-80">Titulaire</p>
      <p className="relative text-sm font-medium break-words">{PAYMENT_DETAILS.accountHolder}</p>
      <dl className="relative mt-2 grid gap-2">
        {rows.map((row) => (
          <div key={row.label} className="flex min-w-0 items-center gap-2">
            <div className="min-w-0 flex-1">
              <dt className="text-xs opacity-80">{row.label}</dt>
              <dd className="font-mono text-sm break-all">{row.value}</dd>
            </div>
            <CopyButton value={row.copy} label={row.label} className="text-primary-foreground hover:bg-white/15 hover:text-primary-foreground" />
          </div>
        ))}
      </dl>
      {PAYMENT_DETAILS.isExample && (
        <p className="relative mt-3 text-xs opacity-80">Coordonnées officielles bientôt disponibles.</p>
      )}
    </div>
  );
}
