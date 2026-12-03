import Link from "next/link";
import { ArrowRight, ShieldAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

interface BlockedDeleteProps {
  /** "Impossible de supprimer « Externat Oran »" */
  title: string;
  /** Why, with counts: "Elle est utilisée par 6 examens." */
  reason: string;
  /** Where to see (and move) what blocks the delete. */
  links?: { href: string; label: string }[];
}

/** Explains a refused delete (database Restrict rule) instead of a bare error. */
export function BlockedDelete({ title, reason, links = [] }: BlockedDeleteProps) {
  return (
    <Alert className="border-amber-500/40 bg-amber-500/5">
      <ShieldAlert className="text-amber-600" aria-hidden="true" />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="grid gap-2">
        <p>{reason}</p>
        {links.length > 0 && (
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {links.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                  {link.label} <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}
