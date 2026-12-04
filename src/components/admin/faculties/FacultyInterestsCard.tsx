"use client";

import { Download, Mail, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { exportFacultyInterestsAction, notifyFacultyInterestsAction } from "@/actions/admin/faculties";
import { ConfirmDialog } from "@/components/admin/kit/ConfirmDialog";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { plural } from "@/lib/format";
import type { FacultyInterests } from "@/types/admin-faculties";

interface FacultyInterestsCardProps {
  facultyId: string;
  interests: FacultyInterests;
  /** Why "Prévenir" can't run yet (A7), or null. */
  blockReason: string | null;
  email: { subject: string; text: string; url: string };
  /** Server time of the render (relative dates). */
  now: number;
}

const sentText = (n: number) => `${n} email${n > 1 ? "s envoyés" : " envoyé"}`;

function download(name: string, csv: string) {
  // BOM: Excel opens UTF-8 accents correctly
  const url = URL.createObjectURL(new Blob(["﻿", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** People who asked to be told when the faculty opens: count, latest emails (masked), CSV, "Prévenir". */
export function FacultyInterestsCard({ facultyId, interests, blockReason, email, now }: FacultyInterestsCardProps) {
  const [confirming, setConfirming] = useState(false);
  const [progress, setProgress] = useState<{ sent: number; remaining: number } | null>(null);
  const [sending, startSending] = useTransition();
  const [exporting, startExport] = useTransition();
  const { total, pending, latest } = interests;

  function exportCsv() {
    startExport(async () => {
      const result = await exportFacultyInterestsAction({ id: facultyId });
      if (!result.success) return void toast.error(result.error);
      download(`interesses-${result.data.slug}.csv`, result.data.csv);
    });
  }

  function notify() {
    startSending(async () => {
      let expected = pending;
      let sent = 0;
      // Each call stops after ~40 s: call again until nobody is left or an email fails
      for (;;) {
        const result = await notifyFacultyInterestsAction({ id: facultyId, expectedPending: expected });
        if (!result.success) {
          toast.error(result.error);
          break;
        }
        sent += result.data.sent;
        expected = result.data.remaining;
        setProgress({ sent, remaining: result.data.remaining });
        if (result.data.error) {
          toast.error(`${sentText(sent)}. ${result.data.error}`);
          break;
        }
        if (result.data.remaining === 0 || result.data.sent === 0) {
          toast.success(`${sent} personne${sent > 1 ? "s prévenues" : " prévenue"}.`);
          break;
        }
      }
      setConfirming(false);
      setProgress(null);
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="grid gap-1">
          <CardTitle className="text-base">Personnes intéressées</CardTitle>
          <CardDescription>
            {total === 0
              ? "Personne n'a encore demandé à être prévenu."
              : `${plural(total, "personne")} · ${pending} pas encore prévenue${pending > 1 ? "s" : ""}`}
          </CardDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportCsv} loading={exporting} disabled={total === 0}>
            <Download /> Exporter CSV
          </Button>
          <Button size="sm" onClick={() => setConfirming(true)} disabled={blockReason !== null}>
            <Send /> {pending > 0 ? `Prévenir ${pending === 1 ? "la personne" : `les ${pending} personnes`}` : "Prévenir"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
        {blockReason && total > 0 && <p className="text-sm text-muted-foreground">{blockReason}</p>}
        {latest.length > 0 && (
          <ul className="divide-y rounded-xl border text-sm" aria-label="Dernières personnes inscrites">
            {latest.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span className="flex items-center gap-2 font-mono text-xs">
                  <Mail className="size-3.5 text-muted-foreground" aria-hidden="true" /> {p.email}
                </span>
                <span className="flex items-center gap-2 text-xs text-muted-foreground">
                  <RelativeTime iso={p.createdAt} now={now} />
                  {p.notifiedAt && <Badge variant="secondary">Prévenue</Badge>}
                </span>
              </li>
            ))}
          </ul>
        )}
        {total > latest.length && <p className="text-xs text-muted-foreground">Les {latest.length} plus récentes ; l&apos;export CSV donne tout.</p>}
      </CardContent>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Prévenir ${plural(pending, "personne")} ?`}
        description={
          <>
            <p>Chaque personne reçoit cet email une seule fois :</p>
            <div className="grid gap-1 rounded-lg border bg-muted/40 p-3 text-foreground">
              <p className="font-semibold">{email.subject}</p>
              <p>{email.text}</p>
              <p className="text-xs text-muted-foreground">Bouton vers {email.url}</p>
            </div>
            {progress && (
              <p role="status">
                {sentText(progress.sent)} · {progress.remaining} restant{progress.remaining > 1 ? "s" : ""}…
              </p>
            )}
          </>
        }
        confirmLabel="Envoyer"
        pending={sending}
        onConfirm={notify}
      />
    </Card>
  );
}
