"use client";

import { ListChecks } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { plural } from "@/lib/format";
import type { BuilderCourse } from "@/types/session";

/** Names shown on the phone summary card before "+ n". */
const NAMES_SHOWN = 3;

interface CourseStepSummaryProps {
  picked: BuilderCourse[];
  courseTotal: number;
  moduleCount: number;
  questions: number;
  onOpen: () => void;
}

/** Phones: the course step as one short card; the list opens in a sheet. */
export function CourseStepSummary({ picked, courseTotal, moduleCount, questions, onOpen }: CourseStepSummaryProps) {
  const names = picked.slice(0, NAMES_SHOWN).map((c) => c.name);
  const more = picked.length - names.length;
  return (
    <div className="grid gap-3 rounded-xl border bg-muted/30 p-3">
      {picked.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Aucun cours choisi · {courseTotal} cours dans {plural(moduleCount, "module")}
        </p>
      ) : (
        <div className="grid gap-1">
          <p className="text-sm font-semibold tabular-nums">
            {picked.length} cours choisi{picked.length > 1 ? "s" : ""} · {plural(questions, "question")}
          </p>
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {names.join(", ")}
            {more > 0 && ` +${more}`}
          </p>
        </div>
      )}
      <Button variant={picked.length === 0 ? "default" : "outline"} className="h-11 rounded-xl" onClick={onOpen}>
        <ListChecks aria-hidden="true" />
        {picked.length === 0 ? "Choisir les cours" : "Modifier les cours"}
      </Button>
    </div>
  );
}

interface CourseSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  picked: number;
  questions: number;
  children: ReactNode;
}

/** Full-height bottom sheet holding the course panel; ticking is live, "Valider" only closes it. */
export function CourseSheet({ open, onOpenChange, picked, questions, children }: CourseSheetProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="h-[100dvh] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[100dvh] data-[vaul-drawer-direction=bottom]:rounded-t-2xl">
        <DrawerHeader className="pb-2 text-left">
          <DrawerTitle>Choisir les cours</DrawerTitle>
          <DrawerDescription>Coche les cours à réviser dans les modules choisis.</DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col px-4">{children}</div>
        <DrawerFooter className="border-t pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <DrawerClose asChild>
            <Button size="lg" className="h-11 rounded-xl text-base font-semibold tabular-nums">
              Valider · {picked} cours{picked > 0 && ` · ${plural(questions, "question")}`}
            </Button>
          </DrawerClose>
        </DrawerFooter>
      </DrawerContent>
    </Drawer>
  );
}
