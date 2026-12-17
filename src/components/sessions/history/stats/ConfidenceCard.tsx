import { TriangleAlert } from "lucide-react";

import type { ConfidenceSummary } from "@/types/session-history";

/** Share correct for Sûr / Pas sûr / Au hasard; "Sûr mais faux" in red (the dangerous ones). */
export function ConfidenceCard({ summary }: { summary: ConfidenceSummary }) {
  const used = summary.shares.filter((s) => s.graded > 0);
  return (
    <section aria-label="Confiance" className="grid content-start gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <div className="grid gap-0.5">
        <h2 className="font-semibold">Confiance</h2>
        <p className="text-xs text-muted-foreground">Part de bonnes réponses selon ce que tu as indiqué en répondant.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-3">
        {used.map((s) => (
          <li key={s.confidence} className="grid gap-1 rounded-xl border bg-muted/30 px-3 py-2">
            <span className="text-sm text-muted-foreground">{s.label}</span>
            <span className="text-xl font-semibold tabular-nums">{s.share} %</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {s.correct} juste{s.correct > 1 ? "s" : ""} sur {s.graded}
            </span>
          </li>
        ))}
      </ul>
      {summary.sureButWrong > 0 && (
        <p className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-semibold">
              Sûr mais faux : {summary.sureButWrong} question{summary.sureButWrong > 1 ? "s" : ""}
            </span>{" "}
            · ce sont les plus dangereuses, revois-les en priorité.
          </span>
        </p>
      )}
    </section>
  );
}
