"use client";

import { Printer } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Opens the browser's print dialog (A4, no margins: set by the page's print styles). */
export function PrintButton() {
  return (
    <Button onClick={() => window.print()}>
      <Printer /> Lancer l&apos;impression
    </Button>
  );
}
