"use client";

import Link from "next/link";
import { ArrowRightLeft, CircleStop, Gift, Globe, Plus, Receipt, Sparkles } from "lucide-react";
import { useState } from "react";

import { RowMenu } from "@/components/admin/kit/RowControls";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { ProofDetailSheet } from "@/components/admin/payments/ProofDetailSheet";
import { TransferSubscriptionDialog } from "@/components/admin/subscriptions/TransferSubscriptionDialog";
import { EndPeriodDialog } from "@/components/admin/users/EndPeriodDialog";
import { GrantYearSheet } from "@/components/admin/users/GrantYearSheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { PERIOD_BADGE } from "@/lib/admin/users";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { GrantFaculty, PeriodOrigin, PeriodRow, SubscriptionGroup } from "@/types/admin-users";
import type { TransferSearchResult } from "@/types/admin-subscriptions";

interface SubscriptionTimelineProps {
  userId: string;
  groups: SubscriptionGroup[];
  grantFaculties: GrantFaculty[];
  transfer: TransferSearchResult;
}

/**
 * Every period of every faculty (future renewals on top), with where it comes from and its
 * actions: ⋮ Terminer / Transférer on periods that still run or start later.
 */
export function SubscriptionTimeline({ userId, groups, grantFaculties, transfer }: SubscriptionTimelineProps) {
  const [granting, setGranting] = useState(false);
  const [ending, setEnding] = useState<PeriodRow | null>(null);
  const [transferring, setTransferring] = useState<string | null>(null);
  const [proofId, setProofId] = useState<string | null>(null);
  const transferable = new Set(transfer.student?.subscriptions.map((s) => s.id));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Abonnements</CardTitle>
        <CardDescription>Par faculté, la période la plus récente en premier.</CardDescription>
        <CardAction>
          <Button size="sm" onClick={() => setGranting(true)} disabled={grantFaculties.length === 0}>
            <Plus /> Offrir une période
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-5">
        {groups.length === 0 && <p className="text-sm text-muted-foreground">Aucun abonnement, dans aucune faculté.</p>}
        {groups.map((group) => (
          <section key={group.facultyId} data-faculty-color={group.color} className="grid gap-2" aria-label={group.name}>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <span className="size-2 rounded-full bg-faculty" aria-hidden="true" />
              {group.name}
              {group.hidden && <Badge variant="secondary">Masquée</Badge>}
            </h3>
            <ol className="grid gap-2 border-l-2 border-faculty/30 pl-3">
              {group.periods.map((period) => (
                <li key={period.id} className={cn("grid gap-1 rounded-xl border bg-card p-3 text-sm", period.status === "expired" && "opacity-75")}>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{period.label}</span>
                    <StatusBadge status={PERIOD_BADGE[period.status]} />
                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                      {formatShortDate(period.startsAt)} → {formatShortDate(period.expiresAt)}
                    </span>
                    {period.status !== "expired" && (
                      <RowMenu name={period.label}>
                        <DropdownMenuItem onSelect={() => setEnding(period)}>
                          <CircleStop /> {period.origin.kind === "trial" ? "Terminer l'essai" : "Terminer / raccourcir"}
                        </DropdownMenuItem>
                        {/* A trial can't be transferred (free-trial part 1) */}
                        {period.origin.kind !== "trial" && (
                          <DropdownMenuItem disabled={!transferable.has(period.id)} onSelect={() => setTransferring(period.id)}>
                            <ArrowRightLeft /> Transférer
                          </DropdownMenuItem>
                        )}
                      </RowMenu>
                    )}
                  </div>
                  <Origin origin={period.origin} onReceipt={setProofId} />
                  {period.afterTrial && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Sparkles className="size-3.5" aria-hidden="true" />
                      Après l&apos;essai : commence à la fin de l&apos;essai gratuit
                    </p>
                  )}
                  {period.opensAlso.length > 0 && (
                    <p className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                      <Globe className="size-3.5" aria-hidden="true" />
                      Ouvre aussi : {period.opensAlso.join(", ")}
                    </p>
                  )}
                  {period.ended && (
                    <p className="text-xs text-muted-foreground">
                      Terminée le {formatShortDate(period.ended.at)}
                      {period.ended.by ? ` par ${period.ended.by}` : ""} · « {period.ended.reason} »
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </CardContent>

      <GrantYearSheet open={granting} onOpenChange={setGranting} userId={userId} faculties={grantFaculties} />
      {ending && <EndPeriodDialog key={ending.id} period={ending} onClose={() => setEnding(null)} />}
      {transferring && (
        <TransferSubscriptionDialog
          key={transferring}
          preset={{ result: transfer, subscriptionId: transferring }}
          open
          onOpenChange={(open) => !open && setTransferring(null)}
        />
      )}
      <ProofDetailSheet proofId={proofId} onClose={() => setProofId(null)} />
    </Card>
  );
}

function Origin({ origin, onReceipt }: { origin: PeriodOrigin; onReceipt: (id: string) => void }) {
  const line = "flex flex-wrap items-center gap-1 text-xs text-muted-foreground";
  switch (origin.kind) {
    case "code":
      return (
        <p className={line}>
          Code <span className="font-mono">{origin.code}</span> ·
          <Link href={origin.batchHref} className="underline-offset-4 hover:text-foreground hover:underline">
            lot {origin.batchLabel ?? "Sans lot"}
          </Link>
        </p>
      );
    case "receipt":
      return (
        <p className={line}>
          <Receipt className="size-3.5" aria-hidden="true" />
          <button type="button" onClick={() => onReceipt(origin.proofId)} className="underline-offset-4 hover:text-foreground hover:underline">
            Reçu de paiement
          </button>
        </p>
      );
    case "payment":
      return <p className={line}>Paiement en ligne</p>;
    case "trial":
      return (
        <p className={line}>
          <Sparkles className="size-3.5" aria-hidden="true" />
          Essai gratuit
        </p>
      );
    case "grant":
      return (
        <p className={line}>
          <Gift className="size-3.5" aria-hidden="true" />
          Offert{origin.by ? ` par ${origin.by}` : ""}
          {origin.reason && <> · « {origin.reason} »</>}
        </p>
      );
    case "transfer":
      return (
        <p className={line}>
          <ArrowRightLeft className="size-3.5" aria-hidden="true" />
          Transféré{origin.from ? ` depuis ${origin.from}` : ""}
          {origin.by ? ` par ${origin.by}` : ""}
        </p>
      );
  }
}
