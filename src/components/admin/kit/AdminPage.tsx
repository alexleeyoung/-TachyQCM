import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

export interface Crumb {
  label: string;
  href?: string;
}

interface AdminPageProps {
  breadcrumb?: Crumb[];
  title: string;
  /** One line under the title: "36 examens · 202 questions". */
  summary?: React.ReactNode;
  /** Primary action(s), right of the title (below it on phones). */
  actions?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}

/** Frame of every admin page: breadcrumb, title, summary, actions, then the content. */
export function AdminPage({ breadcrumb, title, summary, actions, className, children }: AdminPageProps) {
  return (
    <div className={cn("mx-auto grid w-full max-w-6xl gap-6", className)}>
      <header className="grid gap-2">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav aria-label="Fil d'Ariane">
            <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              {breadcrumb.map((crumb, i) => (
                <li key={`${crumb.label}-${i}`} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="size-3" aria-hidden="true" />}
                  {crumb.href ? (
                    <Link href={crumb.href} className="hover:text-foreground hover:underline">
                      {crumb.label}
                    </Link>
                  ) : (
                    <span aria-current={i === breadcrumb.length - 1 ? "page" : undefined}>{crumb.label}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
            {summary && <p className="text-sm text-muted-foreground">{summary}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>}
        </div>
      </header>
      {children}
    </div>
  );
}
