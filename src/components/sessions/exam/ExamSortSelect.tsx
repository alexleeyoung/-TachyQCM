"use client";

import { ArrowDownUp } from "lucide-react";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EXAM_SORTS, SORT_LABELS, type ExamSort } from "@/lib/sessions/exam-filters";
import { cn } from "@/lib/utils";

interface ExamSortSelectProps {
  value: ExamSort;
  onChange: (sort: ExamSort) => void;
  className?: string;
}

export function ExamSortSelect({ value, onChange, className }: ExamSortSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as ExamSort)}>
      <SelectTrigger className={cn("h-10 rounded-xl bg-card", className)} aria-label="Trier les examens">
        <ArrowDownUp className="text-muted-foreground" aria-hidden="true" />
        <span className="text-muted-foreground max-sm:sr-only">Trier :</span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" align="end">
        {EXAM_SORTS.map((sort) => (
          <SelectItem key={sort} value={sort}>
            {SORT_LABELS[sort]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
