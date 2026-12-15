"use client";

import { useOptimistic } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePendingTransition } from "@/components/shared/PendingProvider";
import { Spinner } from "@/components/shared/Spinner";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { visitLabel } from "@/lib/faculty/labels";
import { cn } from "@/lib/utils";

export function YearSwitcher() {
  const { activeYears, year, setYear } = useSelectedYear();
  const { isPending, startTransition } = usePendingTransition();
  // Shows the chosen year at once; the page keeps the old year (dimmed) until the new data arrives
  const [shownSlug, setShownSlug] = useOptimistic(year?.slug ?? "");

  function changeYear(slug: string) {
    startTransition(() => {
      setShownSlug(slug);
      setYear(slug);
    });
  }

  return (
    <div className="relative flex items-center">
      <Spinner
        className={cn(
          "absolute -left-6 text-muted-foreground transition-opacity duration-150",
          isPending ? "opacity-100 delay-150" : "opacity-0 delay-0",
        )}
      />
      <Select value={shownSlug} onValueChange={changeYear} disabled={!year}>
        <SelectTrigger
          size="sm"
          className="w-34 rounded-xl bg-card max-[359px]:w-28 max-[359px]:px-2 font-medium shadow-card dark:shadow-none"
          aria-label="Année d'étude"
          aria-busy={isPending || undefined}
        >
          <SelectValue placeholder="Aucune année" />
        </SelectTrigger>
        <SelectContent align="end">
          {activeYears.map((y) => (
            <SelectItem key={y.id} value={y.slug} textValue={y.name}>
              {y.visitFrom ? (
                <span className="grid leading-tight">
                  {y.name}
                  {/* Cross-faculty part 2: where a visited year comes from (not in the trigger) */}
                  <span className="text-xs text-muted-foreground in-data-[slot=select-value]:hidden">{visitLabel(y.visitFrom)}</span>
                </span>
              ) : (
                y.name
              )}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
