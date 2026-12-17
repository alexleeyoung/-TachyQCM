import { ArrowLeft, SearchX } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Button } from "@/components/ui/button";
import { historyPath } from "@/lib/sessions/history";
import type { HistoryMode } from "@/types/session-history";

/** "Session introuvable", with a link back to the list of its mode. */
export function StatsNotFound({ mode }: { mode: HistoryMode }) {
  return (
    <div className="mx-auto grid max-w-sm justify-items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-card">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <SearchX className="size-6" aria-hidden="true" />
      </span>
      <h1 className="font-semibold">Session introuvable</h1>
      <p className="text-sm text-muted-foreground">Elle n&apos;existe pas ou ne t&apos;appartient pas.</p>
      <Button asChild variant="outline" className="mt-1">
        <FacultyLink href={historyPath(mode)}>
          <ArrowLeft /> Anciennes sessions
        </FacultyLink>
      </Button>
    </div>
  );
}
