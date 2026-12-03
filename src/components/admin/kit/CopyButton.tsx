"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";

interface CopyButtonProps {
  value: string;
  /** What is copied, for the button's name and the toast: "le code". */
  label: string;
  className?: string;
}

/** Copies `value` with a toast; the icon turns into a check for 1.5 s. */
export function CopyButton({ value, label, className }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`Copié : ${label}`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error("Copie impossible. Sélectionne le texte à la main.");
    }
  }

  return (
    <Button type="button" variant="ghost" size="icon-sm" className={className} onClick={copy} aria-label={`Copier ${label}`}>
      {copied ? <Check className="text-emerald-600" /> : <Copy />}
    </Button>
  );
}
