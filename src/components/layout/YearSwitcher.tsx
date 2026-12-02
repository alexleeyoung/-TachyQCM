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

  return (
    <Select value={year?.slug ?? ""} onValueChange={setYear} disabled={!year}>
      <SelectTrigger
        size="sm"
        className="w-34 rounded-xl bg-card font-medium shadow-card dark:shadow-none"
        aria-label="Année d'étude"
      >
        <SelectValue placeholder="Aucune année" />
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
