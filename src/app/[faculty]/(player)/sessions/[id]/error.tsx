"use client"; // Error boundaries must be Client Components

import { ArrowLeft, RotateCw, TriangleAlert } from "lucide-react";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function PlayerError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-svh items-center justify-center p-4">
      <div className="grid max-w-sm justify-items-center gap-3 rounded-2xl border bg-card p-6 text-center shadow-card">
        <span className="flex size-12 items-center justify-center rounded-2xl bg-wrong/10 text-wrong">
          <TriangleAlert className="size-6" aria-hidden="true" />
        </span>
        <h1 className="font-semibold">Impossible de charger la session.</h1>
        <p className="text-sm text-muted-foreground">Tes réponses déjà enregistrées sont gardées. Vérifie ta connexion puis réessaie.</p>
        <div className="mt-1 flex gap-2">
          <Button asChild variant="outline">
            <FacultyLink href="/dashboard">
              <ArrowLeft /> Tableau de bord
            </FacultyLink>
          </Button>
          {/* retry() re-fetches the segment's data, then re-renders it */}
          <Button onClick={() => retry()}>
            <RotateCw /> Réessayer
          </Button>
        </div>
      </div>
    </div>
  );
}
