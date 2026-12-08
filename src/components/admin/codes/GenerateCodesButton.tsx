"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";

import { GenerateCodesSheet } from "@/components/admin/codes/GenerateCodesSheet";
import { Button } from "@/components/ui/button";
import type { CodeYearOption } from "@/types/admin-codes";

interface GenerateCodesButtonProps {
  years: CodeYearOption[];
  labels: string[];
  now: number;
  defaultDay: string;
  minDay: string;
  maxDay: string;
  /** `?new=1` (faculty home shortcut): open the sheet at once. */
  openInitially: boolean;
}

/** "+ Générer des codes" and its sheet (a new sheet, so a new form, each time it opens). */
export function GenerateCodesButton({ openInitially, ...sheet }: GenerateCodesButtonProps) {
  const [open, setOpen] = useState(openInitially);
  const [key, setKey] = useState(0);

  useEffect(() => {
    if (!openInitially) return;
    // Drop `?new=1` so a refresh doesn't open the sheet again
    const params = new URLSearchParams(window.location.search);
    params.delete("new");
    window.history.replaceState(null, "", params.size ? `?${params}` : window.location.pathname);
  }, [openInitially]);

  return (
    <>
      <Button
        onClick={() => {
          setKey((k) => k + 1);
          setOpen(true);
        }}
        disabled={sheet.years.length === 0}
        title={sheet.years.length === 0 ? "Ouvre d'abord un niveau dans cette faculté" : undefined}
      >
        <Plus /> Générer des codes
      </Button>
      <GenerateCodesSheet key={key} open={open} onOpenChange={setOpen} {...sheet} />
    </>
  );
}
