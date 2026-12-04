import { Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** "Prix de lancement · jusqu'au 31 janvier" (I6), on the offer cards and in the payment drawer. */
export function LaunchPrice({ label, className }: { label: string; className?: string }) {
  return (
    <p className={cn("flex flex-wrap items-center gap-1.5 text-xs", className)}>
      <Badge className="gap-1 bg-amber-500/15 text-amber-800 dark:text-amber-300">
        <Sparkles className="size-3" aria-hidden="true" /> Prix de lancement
      </Badge>
      <span className="font-medium text-amber-800 dark:text-amber-300">{label}</span>
    </p>
  );
}
