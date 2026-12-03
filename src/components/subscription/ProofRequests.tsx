"use client";

import { CircleCheck, CircleX, Hourglass, RotateCcw } from "lucide-react";

import { usePurchase } from "@/components/subscription/PurchaseProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemMedia, ItemTitle } from "@/components/ui/item";
import { RECEIPT_REVIEW_DELAY } from "@/lib/constants/payment";
import { formatDate, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProofRequest, ProofStatus } from "@/types/subscription";

const STATUS: Record<ProofStatus, { label: string; icon: typeof Hourglass; tile: string }> = {
  PENDING: { label: "En vérification", icon: Hourglass, tile: "bg-qcm/15 text-qcm" },
  APPROVED: { label: "Approuvé", icon: CircleCheck, tile: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400" },
  REJECTED: { label: "Refusé", icon: CircleX, tile: "bg-destructive/15 text-destructive" },
};

/** Envoyé → En vérification → Approuvé / Refusé, the current step highlighted. */
function StatusTrack({ status }: { status: ProofStatus }) {
  const last = status === "REJECTED" ? "Refusé" : "Approuvé";
  const steps = ["Envoyé", "En vérification", last];
  const current = status === "PENDING" ? 1 : 2;
  return (
    <ol className="flex flex-wrap items-center gap-1.5 text-[11px]" aria-label={`Statut : ${STATUS[status].label}`}>
      {steps.map((step, i) => (
        <li key={step} className="flex items-center gap-1.5">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-medium",
              i < current && "bg-muted text-muted-foreground",
              i === current && status === "REJECTED" && "bg-destructive/15 text-destructive",
              i === current && status === "APPROVED" && "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
              i === current && status === "PENDING" && "bg-qcm/15 text-qcm",
              i > current && "text-muted-foreground/60",
            )}
          >
            {step}
          </span>
          {i < steps.length - 1 && <span className="h-px w-3 bg-border" aria-hidden="true" />}
        </li>
      ))}
    </ol>
  );
}

/** "Mes demandes": status of the receipts the student sent. */
export function ProofRequests({ proofs }: { proofs: ProofRequest[] }) {
  const { open } = usePurchase();
  if (proofs.length === 0) return null;

  return (
    <Card id="requests" className="scroll-mt-24 motion-safe:animate-rise-in">
      <CardHeader>
        <CardTitle>Mes demandes</CardTitle>
      </CardHeader>
      <CardContent>
        <ItemGroup className="gap-3">
          {proofs.map((p) => {
            const status = STATUS[p.status];
            return (
              <Item key={p.id} variant="outline" className="items-start rounded-xl">
                <ItemMedia>
                  <span className={cn("flex size-10 items-center justify-center rounded-xl", status.tile)}>
                    <status.icon className="size-5" aria-hidden="true" />
                  </span>
                </ItemMedia>
                <ItemContent className="min-w-0 gap-2">
                  <ItemTitle>
                    {p.yearName} · {formatPrice(p.amountDzd)}
                  </ItemTitle>
                  <ItemDescription>
                    Envoyé le {formatDate(p.createdAt)}
                    {p.status === "PENDING" && ` · vérification ${RECEIPT_REVIEW_DELAY}`}
                    {p.reviewedAt && ` · traité le ${formatDate(p.reviewedAt)}`}
                  </ItemDescription>
                  <StatusTrack status={p.status} />
                  {p.status === "REJECTED" && p.rejectionReason && (
                    <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">Motif : {p.rejectionReason}</p>
                  )}
                </ItemContent>
                {p.status === "REJECTED" && (
                  <ItemActions className="basis-full sm:basis-auto">
                    <Button size="sm" variant="outline" className="w-full sm:w-auto" onClick={() => open(p.facultyYearId)}>
                      <RotateCcw /> Renvoyer un reçu
                    </Button>
                  </ItemActions>
                )}
              </Item>
            );
          })}
        </ItemGroup>
      </CardContent>
    </Card>
  );
}
