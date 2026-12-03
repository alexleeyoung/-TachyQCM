"use client";

import { ArrowLeft, ArrowRight, Check, Grid3x3, Trophy } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface PrimaryAction {
  label: string;
  kind: "validate" | "next" | "finish" | "none";
  disabled: boolean;
  busy: boolean;
}

interface PlayerNavProps {
  primary: PrimaryAction;
  canPrev: boolean;
  canSkip: boolean;
  onPrev: () => void;
  onSkip: () => void;
  onPrimary: () => void;
  onMap: () => void;
}

function PrimaryIcon({ kind }: { kind: PrimaryAction["kind"] }) {
  if (kind === "validate") return <Check />;
  if (kind === "finish") return <Trophy />;
  return <ArrowRight />;
}

/** Desktop / tablet: under the question card. */
export function PlayerNavInline({ primary, canPrev, canSkip, onPrev, onSkip, onPrimary }: PlayerNavProps) {
  return (
    <div className="hidden items-center gap-2 md:flex">
      <Button variant="ghost" onClick={onPrev} disabled={!canPrev}>
        <ArrowLeft /> Précédent
      </Button>
      <div className="ml-auto flex items-center gap-2">
        {canSkip && (
          <Button variant="ghost" onClick={onSkip}>
            Passer pour l&apos;instant <ArrowRight />
          </Button>
        )}
        {primary.kind !== "none" && (
          <Button size="lg" className="h-11 min-w-44 rounded-xl px-5" disabled={primary.disabled} loading={primary.busy} onClick={onPrimary}>
            {primary.kind === "validate" && <PrimaryIcon kind={primary.kind} />}
            {primary.label}
            {primary.kind !== "validate" && <PrimaryIcon kind={primary.kind} />}
          </Button>
        )}
      </div>
    </div>
  );
}

/** Mobile: sticky bottom bar with safe-area insets. */
export function PlayerNavMobile({ primary, canPrev, onPrev, onPrimary, onMap }: PlayerNavProps) {
  return (
    <nav
      aria-label="Navigation de la session"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center gap-2">
        <Button variant="outline" size="icon-lg" className="size-11 rounded-xl" onClick={onPrev} disabled={!canPrev} aria-label="Question précédente">
          <ArrowLeft />
        </Button>
        <Button
          className={cn("h-11 flex-1 rounded-xl text-base", primary.kind === "none" && "invisible")}
          disabled={primary.disabled}
          loading={primary.busy}
          onClick={onPrimary}
        >
          {primary.kind === "validate" && <PrimaryIcon kind={primary.kind} />}
          {primary.label}
          {primary.kind !== "validate" && <PrimaryIcon kind={primary.kind} />}
        </Button>
        <Button variant="outline" size="icon-lg" className="size-11 rounded-xl" onClick={onMap} aria-label="Carte des questions">
          <Grid3x3 />
        </Button>
      </div>
    </nav>
  );
}
