import { ArrowLeft, SearchX } from "lucide-react";
import { FacultyLink } from "@/components/faculty/FacultyLink";

import { Button } from "@/components/ui/button";

export default function SessionNotFound() {
  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <div className="grid max-w-sm justify-items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-card">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
          <SearchX className="size-6" aria-hidden="true" />
        </span>
        <h1 className="font-semibold">Session introuvable</h1>
        <p className="text-sm text-muted-foreground">Elle n&apos;existe pas ou ne t&apos;appartient pas.</p>
        <Button asChild variant="outline" className="mt-1">
          <FacultyLink href="/dashboard">
            <ArrowLeft /> Tableau de bord
          </FacultyLink>
        </Button>
      </div>
    </div>
  );
}
