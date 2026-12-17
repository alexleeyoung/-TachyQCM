import { ArrowLeft, SearchX } from "lucide-react";

import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Button } from "@/components/ui/button";
import { HISTORY_PATH } from "@/lib/sessions/history";

export default function SessionStatsNotFound() {
  return (
    <div className="mx-auto grid max-w-sm justify-items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-card">
      <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
        <SearchX className="size-6" aria-hidden="true" />
      </span>
      <h1 className="font-semibold">Session introuvable</h1>
      <p className="text-sm text-muted-foreground">Elle n&apos;existe pas ou ne t&apos;appartient pas.</p>
      <Button asChild variant="outline" className="mt-1">
        <FacultyLink href={HISTORY_PATH}>
          <ArrowLeft /> Anciennes sessions
        </FacultyLink>
      </Button>
    </div>
  );
}
