import { ChartColumn } from "lucide-react";

import { CreateSessionMenu } from "@/components/sessions/CreateSessionMenu";

/** No answer yet in the selected year. */
export function StatisticsEmpty({ yearName, yearSlug }: { yearName: string; yearSlug: string }) {
  return (
    <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-12 text-center">
      <ChartColumn className="size-8 text-correct" aria-hidden="true" />
      <h2 className="text-lg font-semibold text-balance">Tu n&apos;as encore répondu à aucune question en {yearName}</h2>
      <p className="max-w-sm text-sm text-pretty text-muted-foreground">
        Fais une première session : tes taux de réussite par module et par cours apparaîtront ici.
      </p>
      <CreateSessionMenu yearSlug={yearSlug} />
    </div>
  );
}
