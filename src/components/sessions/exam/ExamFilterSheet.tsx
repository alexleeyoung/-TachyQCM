"use client";

import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ExamFilterRows, type ExamFilterRowsProps } from "@/components/sessions/exam/ExamFilterRows";
import { plural } from "@/lib/format";
import { activeFilterCount } from "@/lib/sessions/exam-filters";
import { cn } from "@/lib/utils";

interface ExamFilterSheetProps extends ExamFilterRowsProps {
  shown: number;
  className?: string;
}

/** Below md: "Filtres (n)" opens the same filter rows in a bottom sheet. Module chips stay on the page. */
export function ExamFilterSheet({ shown, className, ...rows }: ExamFilterSheetProps) {
  const active = activeFilterCount(rows.filters, ["status", "fresh", "years", "periods", "sourceKinds", "content"]);
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline" className={cn("h-10 rounded-xl bg-card", className)}>
          <SlidersHorizontal aria-hidden="true" />
          Filtres
          {active > 0 && (
            <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">
              {active}
              <span className="sr-only"> actifs</span>
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[85dvh] rounded-t-2xl pb-[env(safe-area-inset-bottom)]">
        <SheetHeader>
          <SheetTitle>Filtres</SheetTitle>
          <SheetDescription>Sans choix, tout est inclus. Plusieurs choix s&apos;additionnent.</SheetDescription>
        </SheetHeader>
        <div className="overflow-y-auto px-4">
          <ExamFilterRows {...rows} />
        </div>
        <SheetFooter>
          <SheetClose asChild>
            <Button className="w-full rounded-xl" size="lg">
              Voir {plural(shown, "examen")}
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
