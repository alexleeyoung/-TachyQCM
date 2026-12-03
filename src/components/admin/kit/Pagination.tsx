"use client";

import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { useTableParams } from "@/components/admin/kit/use-table-params";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PAGE_SIZES, type PageWindow } from "@/lib/admin/table-url";

interface PaginationProps {
  total: number;
  window: PageWindow;
  size: number;
}

/** "1–25 sur 36", previous / next, page size. The page lives in the URL. */
export function Pagination({ total, window, size }: PaginationProps) {
  const { hrefWith, setParams } = useTableParams();
  const pageHref = (page: number) => hrefWith({ page: page > 1 ? String(page) : null });

  return (
    <nav aria-label="Pagination" className="flex flex-wrap items-center justify-between gap-3 text-sm">
      <p className="text-muted-foreground tabular-nums" aria-live="polite">
        {total === 0 ? "Aucun résultat" : `${window.from}–${window.to} sur ${total}`}
      </p>
      <div className="flex items-center gap-2">
        <PageLink href={pageHref(window.page - 1)} disabled={window.page <= 1} label="Page précédente">
          <ChevronLeft />
        </PageLink>
        <span className="tabular-nums">
          {window.page} / {window.pageCount}
        </span>
        <PageLink href={pageHref(window.page + 1)} disabled={window.page >= window.pageCount} label="Page suivante">
          <ChevronRight />
        </PageLink>
        <Select value={String(size)} onValueChange={(v) => setParams({ size: v === String(PAGE_SIZES[0]) ? null : v })}>
          <SelectTrigger className="h-8 w-28 rounded-lg bg-card" aria-label="Lignes par page">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((s) => (
              <SelectItem key={s} value={String(s)}>
                {s} / page
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </nav>
  );
}

function PageLink({ href, disabled, label, children }: { href: string; disabled: boolean; label: string; children: React.ReactNode }) {
  if (disabled) {
    return (
      <Button variant="outline" size="icon-sm" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="icon-sm">
      <Link href={href} scroll={false} aria-label={label}>
        {children}
      </Link>
    </Button>
  );
}
