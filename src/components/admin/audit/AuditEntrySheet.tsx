"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { useEffect, useState } from "react";

import { auditEntryAction } from "@/actions/admin/audit";
import { AuditDiff } from "@/components/admin/audit/AuditDiff";
import { ActorAvatar, AuditActionBadge, AuditFacultyChip, EntityTypeBadge, actorName } from "@/components/admin/audit/AuditBits";
import { CopyButton } from "@/components/admin/kit/CopyButton";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { formatDateTime } from "@/lib/format";
import type { AuditEntryDetail } from "@/types/admin-audit";

interface AuditEntrySheetProps {
  /** The entry to show; null closes the sheet. */
  entryId: string | null;
  onClose: () => void;
}

type Loaded = { id: string; entry: AuditEntryDetail | null; error: string | null };

/** One audit entry: who, when, the sentence, then the changed fields (all with "Afficher tout"). */
export function AuditEntrySheet({ entryId, onClose }: AuditEntrySheetProps) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    if (!entryId) return;
    let cancelled = false;
    (async () => {
      const result = await auditEntryAction({ id: entryId });
      if (cancelled) return;
      setLoaded(result.success ? { id: entryId, entry: result.data, error: null } : { id: entryId, entry: null, error: result.error });
    })();
    return () => {
      cancelled = true;
    };
  }, [entryId]);

  const current = loaded?.id === entryId ? loaded : null;

  return (
    <Sheet open={entryId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full gap-0 overflow-y-auto sm:max-w-xl">
        <SheetHeader className="border-b">
          <SheetTitle>Détail de la modification</SheetTitle>
          <SheetDescription>{current?.entry ? formatDateTime(current.entry.createdAt) : "Chargement…"}</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 p-4">
          {current?.error && <p className="text-sm text-destructive">{current.error}</p>}
          {!current && <EntrySkeleton />}
          {current?.entry && (
            <>
              <EntryHeader entry={current.entry} />
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium">{showAll ? "Tous les champs" : "Champs modifiés"}</h3>
                <div className="flex items-center gap-2">
                  <Switch id="audit-show-all" checked={showAll} onCheckedChange={setShowAll} />
                  <Label htmlFor="audit-show-all" className="text-sm font-normal">
                    Afficher tout
                  </Label>
                </div>
              </div>
              <AuditDiff before={current.entry.before} after={current.entry.after} names={current.entry.names} showAll={showAll} />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function EntryHeader({ entry }: { entry: AuditEntryDetail }) {
  return (
    <div className="grid gap-3">
      <div className="flex items-start gap-3">
        <ActorAvatar actor={entry.actor} />
        <p className="min-w-0 text-sm">
          <span className="font-medium">{actorName(entry.actor)}</span> {entry.summary}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <AuditActionBadge action={entry.action} />
        <EntityTypeBadge type={entry.entityType} />
        <AuditFacultyChip faculty={entry.faculty} />
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>
          Identifiant : <span className="font-mono">{entry.entityId}</span>
        </span>
        <CopyButton value={entry.entityId} label="l'identifiant" />
      </div>
      {entry.link ? (
        <Button asChild variant="outline" size="sm" className="justify-self-start">
          <Link href={entry.link.href}>
            {entry.link.label} <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">L&apos;élément n&apos;existe plus.</p>
      )}
    </div>
  );
}

function EntrySkeleton() {
  return (
    <div className="grid gap-3" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;entrée</span>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-5 w-48" />
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-20 w-full" />
    </div>
  );
}
