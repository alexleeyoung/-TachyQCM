"use client";

import { ChevronUp, Play } from "lucide-react";
import type { ComponentProps } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { MatchCounter } from "@/components/sessions/new/MatchCounter";
import { SelectionTray } from "@/components/sessions/new/SelectionTray";
import { SessionOptions } from "@/components/sessions/new/SessionOptions";
import { cn } from "@/lib/utils";
import type { BuilderModule } from "@/types/session";

export interface StartProps {
  onStart: () => void;
  canStart: boolean;
  starting: boolean;
  count: number;
}

export interface SummaryProps {
  modules: BuilderModule[];
  moduleIndex: Map<string, number>;
  selected: string[];
  onRemove: (courseId: string) => void;
  onRemoveModule: (moduleId: string) => void;
  onClear: () => void;
  counter: Omit<ComponentProps<typeof MatchCounter>, "className">;
  options: ComponentProps<typeof SessionOptions>;
  start: StartProps;
}

export function StartButton({ onStart, canStart, starting, count, className }: StartProps & { className?: string }) {
  return (
    <Button size="lg" className={cn("h-11 rounded-xl text-base font-semibold", className)} onClick={onStart} disabled={!canStart} loading={starting}>
      <Play className="fill-current" aria-hidden="true" />
      {starting ? "Création…" : canStart ? `Commencer (${count})` : "Commencer"}
    </Button>
  );
}

/**
 * Counter, selection, options and start button.
 * "side": sticky column from lg; "inline": last card of the form below lg
 * (the tray lives in the sticky bar's sheet there, the start button in the bar).
 */
export function SummaryPanel({ variant, className, ...props }: SummaryProps & { variant: "side" | "inline"; className?: string }) {
  const side = variant === "side";
  return (
    <Card className={cn("motion-safe:animate-rise-in", className)}>
      <CardContent className="grid gap-5">
        {side && <p className="eyebrow">Résumé</p>}
        <MatchCounter {...props.counter} />
        {side && (
          <>
            <Separator />
            <SelectionTray
              modules={props.modules}
              moduleIndex={props.moduleIndex}
              selected={props.selected}
              onRemove={props.onRemove}
              onRemoveModule={props.onRemoveModule}
              onClear={props.onClear}
              className="max-h-64 overflow-y-auto pr-1"
            />
          </>
        )}
        <Separator />
        <SessionOptions {...props.options} />
        {side && <StartButton {...props.start} className="w-full" />}
      </CardContent>
    </Card>
  );
}

/** Below lg: always-visible bar above the bottom nav with the count, the selection sheet and Commencer. */
export function MobileStartBar(props: SummaryProps) {
  const { counter, selected } = props;
  return (
    <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-border/60 bg-background/85 px-4 py-3 backdrop-blur-xl md:bottom-0 md:pb-[calc(0.75rem+env(safe-area-inset-bottom))] lg:hidden">
      <div className="mx-auto flex max-w-3xl items-center gap-3">
        <Sheet>
          <SheetTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 flex-1 flex-col items-start rounded-lg px-1 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <span className="text-sm font-semibold tabular-nums">
                {counter.hasCourses ? `${counter.total} question${counter.total > 1 ? "s" : ""}` : "Aucun cours"}
              </span>
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                {selected.length} cours choisi{selected.length > 1 ? "s" : ""}
                <ChevronUp className="size-3.5" aria-hidden="true" />
              </span>
            </button>
          </SheetTrigger>
          <SheetContent side="bottom" className="max-h-[80dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
            <SheetHeader>
              <SheetTitle>Ma sélection</SheetTitle>
              <SheetDescription>Retire un cours, ou efface toute la sélection.</SheetDescription>
            </SheetHeader>
            <div className="overflow-y-auto px-4 pb-6">
              <SelectionTray
                modules={props.modules}
                moduleIndex={props.moduleIndex}
                selected={props.selected}
                onRemove={props.onRemove}
                onRemoveModule={props.onRemoveModule}
                onClear={props.onClear}
              />
            </div>
          </SheetContent>
        </Sheet>
        <StartButton {...props.start} className="shrink-0" />
      </div>
    </div>
  );
}
