"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { pageNumbers } from "@/lib/sessions/history";
import { cn } from "@/lib/utils";

interface HistoryPaginationProps {
  page: number;
  pageCount: number;
  /** Full href of a page (filters kept). */
  hrefOf: (page: number) => string;
}

/** "Précédent · 1 2 3 … 9 · Suivant" from 640px; "Précédent · Page 2 sur 9 · Suivant" below. Real links. */
export function HistoryPagination({ page, pageCount, hrefOf }: HistoryPaginationProps) {
  if (pageCount <= 1) return null;
  return (
    <nav aria-label="Pagination des sessions" className="flex items-center justify-between gap-2 sm:justify-center">
      <PageLink href={hrefOf(page - 1)} disabled={page <= 1} label="Page précédente">
        <ChevronLeft aria-hidden="true" />
        <span className="max-sm:sr-only">Précédent</span>
      </PageLink>

      <p className="text-sm text-muted-foreground tabular-nums sm:hidden">
        Page {page} sur {pageCount}
      </p>
      <ul className="hidden items-center gap-1 sm:flex">
        {pageNumbers(page, pageCount).map((p, i) =>
          p === "gap" ? (
            <li key={`gap-${i}`} className="px-1 text-muted-foreground" aria-hidden="true">
              …
            </li>
          ) : (
            <li key={p}>
              <Button
                asChild
                size="icon-sm"
                variant={p === page ? "default" : "ghost"}
                className={cn("tabular-nums", p === page && "pointer-events-none")}
              >
                <Link href={hrefOf(p)} aria-label={`Page ${p}`} aria-current={p === page ? "page" : undefined}>
                  {p}
                </Link>
              </Button>
            </li>
          ),
        )}
      </ul>

      <PageLink href={hrefOf(page + 1)} disabled={page >= pageCount} label="Page suivante">
        <span className="max-sm:sr-only">Suivant</span>
        <ChevronRight aria-hidden="true" />
      </PageLink>
    </nav>
  );
}

function PageLink({ href, disabled, label, children }: { href: string; disabled: boolean; label: string; children: ReactNode }) {
  if (disabled) {
    return (
      <Button variant="outline" size="sm" disabled aria-label={label} className="rounded-xl">
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm" className="rounded-xl">
      <Link href={href} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
