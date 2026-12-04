"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import { RotateCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function DashboardError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto w-full max-w-6xl">
      <Card>
        <CardContent className="flex flex-col items-center gap-2 px-4 py-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-wrong/10 text-wrong">
            <TriangleAlert className="size-6" aria-hidden="true" />
          </span>
          <p className="mt-1 font-semibold">Impossible de charger ton tableau de bord.</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Vérifie ta connexion puis réessaie. Si le problème continue, reviens un peu plus tard.
          </p>
          {/* retry() re-fetches the segment's data, then re-renders it */}
          <Button size="sm" className="mt-2 rounded-xl" onClick={() => retry()}>
            <RotateCw /> Réessayer
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
