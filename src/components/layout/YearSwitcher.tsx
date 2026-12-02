"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSelectedYear } from "@/hooks/use-selected-year";

export function YearSwitcher() {
  const { activeYears, year, setYear } = useSelectedYear();

  if (!year) return null;

  return (
    <Select value={year.slug} onValueChange={setYear}>
      <SelectTrigger
        size="sm"
        className="w-34 rounded-xl bg-card font-medium shadow-card dark:shadow-none"
        aria-label="Année d'étude"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent align="end">
        {activeYears.map((y) => (
          <SelectItem key={y.id} value={y.slug}>
            {y.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
