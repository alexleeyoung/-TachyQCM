import Link from "next/link";
import { CircleCheck, Clock, CircleX } from "lucide-react";

import { Card } from "@/components/ui/card";
import { REQUEST_STATUS_LABELS, requestLabel, requestResultPath } from "@/lib/admin/team";
import { formatShortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ContentRequestRow, RequestLists } from "@/types/admin-team";

const ICON = { OPEN: Clock, DONE: CircleCheck, REJECTED: CircleX } as const;
const TONE = { OPEN: "text-muted-foreground", DONE: "text-correct", REJECTED: "text-wrong" } as const;

/** The requester's home (T3): what they asked an admin for, and the answers of the last 30 days. */
export function MyRequestsList({ slug, requests }: { slug: string; requests: RequestLists }) {
  const rows = [...requests.open, ...requests.handled];
  return (
    <Card className="gap-0 py-0">
      <ul className="divide-y">
        {rows.map((r) => (
          <RequestRow key={r.id} slug={slug} request={r} />
        ))}
      </ul>
    </Card>
  );
}

function RequestRow({ slug, request: r }: { slug: string; request: ContentRequestRow }) {
  const Icon = ICON[r.status];
  const href = requestResultPath(slug, r);
  const when = r.handledAt ? `le ${formatShortDate(r.handledAt)}` : `demandé le ${formatShortDate(r.createdAt)}`;
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <Icon className={cn("mt-0.5 size-4 shrink-0", TONE[r.status])} aria-hidden="true" />
      <div className="min-w-0 flex-1 text-sm">
        <p>
          <span className="text-muted-foreground">{r.kind === "EXAM" ? "Examen" : "Cours"} · </span>
          {href ? (
            <Link href={href} className="font-medium hover:text-primary hover:underline">
              {requestLabel(r)}
            </Link>
          ) : (
            <span className="font-medium">{requestLabel(r)}</span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          <span className={TONE[r.status]}>{REQUEST_STATUS_LABELS[r.status]}</span>
          {r.handledByName && ` par ${r.handledByName}`} · {when}
        </p>
        {r.responseNote && <p className="mt-1 text-muted-foreground">« {r.responseNote} »</p>}
      </div>
    </li>
  );
}
