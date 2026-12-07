import { Stethoscope } from "lucide-react";

import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { QuestionImage } from "@/components/sessions/player/ImageViewer";
import { FormattedText } from "@/components/shared/FormattedText";
import { Badge } from "@/components/ui/badge";
import { defaultImageAlt } from "@/lib/admin/content-image";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { cn } from "@/lib/utils";
import type { PreviewItem, PreviewQuestion } from "@/types/admin-exams";

const HINTS = { QCM: "Plusieurs rÃ©ponses possibles", QCS: "Une seule rÃ©ponse", QROC: "RÃ©ponse courte" } as const;

/** One question as the player shows it before an answer: statement, image, options (no correction). */
function PreviewCard({ q, total, inCase }: { q: PreviewQuestion; total: number; inCase: boolean }) {
  const meta = TYPE_FILTER_META[inCase ? "CAS_CLINIQUE" : q.type];
  return (
    <article
      aria-label={`Question ${q.number}`}
      className={cn("grid gap-4 rounded-2xl border bg-card p-4 shadow-card sm:p-6", q.status === "DRAFT" && "border-dashed border-amber-500/60")}
    >
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="eyebrow">
          Question <span className="text-sm text-foreground tabular-nums">{String(q.number).padStart(2, "0")}</span> / {total}
        </p>
        <Badge variant="outline" className={cn("gap-1", meta.text)}>
          <meta.icon aria-hidden="true" /> {q.type}
        </Badge>
        {q.status === "DRAFT" && <StatusBadge status="draft" className="ml-auto" />}
      </header>
      <div className="grid gap-1.5">
        <h2 className="text-lg leading-snug font-semibold tracking-tight text-pretty">
          <FormattedText text={q.statement} />
        </h2>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
          <span>{HINTS[q.type]}</span>
          <span className="text-xs">{q.courseName}</span>
        </p>
      </div>
      {q.imageUrl && <QuestionImage src={q.imageUrl} alt={q.imageAlt ?? defaultImageAlt("question", q.number)} />}
      {q.type === "QROC" ? (
        <div className="min-h-20 rounded-xl border border-dashed bg-muted/30 px-3 py-3 text-sm text-muted-foreground">
          Zone de rÃ©ponse libre de l&apos;Ã©tudiant
        </div>
      ) : q.options.length === 0 ? (
        <p className="text-sm text-amber-700 dark:text-amber-400">Aucune option saisie.</p>
      ) : (
        <ul className="grid gap-2" aria-label="Options">
          {q.options.map((o) => (
            <li key={o.label} className="flex min-h-14 items-start gap-3 rounded-xl border bg-card px-3 py-3">
              <span
                className={cn("flex size-8 shrink-0 items-center justify-center bg-muted text-sm font-semibold", q.type === "QCS" ? "rounded-full" : "rounded-lg")}
                aria-hidden="true"
              >
                {o.label}
              </span>
              <span className="pt-1 leading-snug text-pretty">
                <span className="sr-only">{o.label}. </span>
                <FormattedText text={o.text} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}

/** The whole exam on one page, in the order students get it. */
export function ExamPreviewList({ items }: { items: PreviewItem[] }) {
  const total = items.reduce((n, item) => n + (item.kind === "question" ? 1 : item.questions.length), 0);
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-6">
      {items.map((item) =>
        item.kind === "question" ? (
          <PreviewCard key={item.question.id} q={item.question} total={total} inCase={false} />
        ) : (
          <section key={item.id} aria-label={`Cas clinique ${item.number}`} className="grid gap-4">
            <div className="grid gap-3 rounded-2xl border border-l-4 border-l-cas-clinique bg-card p-4 shadow-card">
              <p className="eyebrow flex items-center gap-2 text-cas-clinique">
                <Stethoscope className="size-4" aria-hidden="true" /> Cas clinique {item.number}
              </p>
              <p className="leading-relaxed text-pretty">
                <FormattedText text={item.statement} />
              </p>
              {item.imageUrl && <QuestionImage src={item.imageUrl} alt={item.imageAlt ?? defaultImageAlt("case", item.number)} />}
            </div>
            <div className="grid gap-4 border-l-2 border-cas-clinique/30 pl-3 sm:pl-5">
              {item.questions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune question dans ce cas.</p>
              ) : (
                item.questions.map((q) => <PreviewCard key={q.id} q={q} total={total} inCase />)
              )}
            </div>
          </section>
        ),
      )}
    </div>
  );
}
