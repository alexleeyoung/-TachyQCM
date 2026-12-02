"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Copies a value (account number…) and confirms with a check and a toast. */
export function CopyButton({ value, label, className }: { value: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copié`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: the value stays visible and selectable
    }
  }

  return (
    <Button type="button" variant="ghost" size="icon" className={cn("size-8 shrink-0", className)} onClick={copy} aria-label={`Copier ${label}`}>
      {copied ? <Check /> : <Copy />}
    </Button>
  );
}
