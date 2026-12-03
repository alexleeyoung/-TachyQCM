"use client";

import { ChevronUp } from "lucide-react";
import type { ComponentProps } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ExamTray } from "@/components/sessions/exam/ExamTray";
import { SessionModeField } from "@/components/sessions/new/SessionOptions";
import { StartButton, type StartProps } from "@/components/sessions/new/SessionSummary";
import { plural } from "@/lib/format";

export interface ExamSummaryProps {
  tray: ComponentProps<typeof ExamTray>;
  mode: ComponentProps<typeof SessionModeField>;
  start: StartProps;
}

/** From lg: sticky column with the tray, the mode and Commencer. */
export function ExamSummaryPanel({ tray, mode, start }: ExamSummaryProps) {
  return (
    <Card className="motion-safe:animate-rise-in">
      <CardContent className="grid gap-5">
        <ExamTray {...tray} className="[&>ol]:max-h-80 [&>ol]:overflow-y-auto [&>ol]:pr-1" />
        <Separator />
        <SessionModeField {...mode} />
        <StartButton {...start} className="w-full" />
      </CardContent>
    </Card>
  );
}

/** Below lg: bar above the bottom nav; its left part opens the tray and the mode in a sheet. */
export function ExamMobileBar({ tray, mode, start }: ExamSummaryProps) {
  const count = tray.items.length;
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-border/60 bg-background/85 px-4 py-3 backdrop-blur-xl md:bottom-0 md:pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <Sheet>
          <SheetTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 flex-1 flex-col items-start rounded-lg px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="text-sm font-semibold tabular-nums">{count > 0 ? plural(count, "examen") : "Aucun examen"}</span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
                {count > 0 ? plural(tray.totals.questions, "question") : "Mes examens et mode"}
                <ChevronUp className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
            <SheetHeader>
              <SheetTitle>Mes examens</SheetTitle>
              <SheetDescription>Réordonne, retire un examen, puis choisis le mode.</SheetDescription>
            </SheetHeader>
            <div className="grid gap-5 overflow-y-auto px-4 pb-6">
              <ExamTray {...tray} />
              <Separator />
              <SessionModeField {...mode} />
            </div>
          </SheetContent>
        </Sheet>
        <StartButton {...start} className="shrink-0" />
      </div>
    </div>
  );
}
