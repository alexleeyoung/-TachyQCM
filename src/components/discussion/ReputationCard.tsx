import { Award, ChevronUp, MessageCircle } from "lucide-react";

import { ReputationTag } from "@/components/sessions/player/comments/CommentTags";
import { nextLevelText, reputationLevel } from "@/lib/comments/reputation";

interface ReputationCardProps {
  ups: number;
  total: number;
  facultyName: string;
}

/** ▲ received in the faculty, the tag earned and the next one (comments part 4). */
export function ReputationCard({ ups, total, facultyName }: ReputationCardProps) {
  const level = reputationLevel(ups);
  const next = nextLevelText(ups);
  return (
    <section aria-label="Ma réputation" className="grid gap-3 rounded-2xl border bg-card p-4 shadow-card sm:p-5">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <p className="flex items-center gap-2">
          <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary" aria-hidden="true">
            <ChevronUp className="size-5" />
          </span>
          <span className="grid">
            <span className="text-xl font-semibold tabular-nums">{ups}</span>
            <span className="text-xs text-muted-foreground">{ups > 1 ? "ups reçus" : "up reçu"} à {facultyName}</span>
          </span>
        </p>
        <p className="flex items-center gap-2">
          <span className="grid size-10 place-items-center rounded-xl bg-muted text-muted-foreground" aria-hidden="true">
            <MessageCircle className="size-5" />
          </span>
          <span className="grid">
            <span className="text-xl font-semibold tabular-nums">{total}</span>
            <span className="text-xs text-muted-foreground">{total > 1 ? "commentaires et réponses" : "commentaire ou réponse"}</span>
          </span>
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {level ? (
          <>
            <span className="text-muted-foreground">Ton badge :</span> <ReputationTag label={level} />
          </>
        ) : (
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <Award className="size-4" aria-hidden="true" /> Pas encore de badge
          </span>
        )}
        {next && <span className="text-muted-foreground">· {next}</span>}
      </div>
      <p className="text-xs text-muted-foreground">
        Les badges s&apos;affichent à côté de ton nom dans les commentaires : Contributeur dès 10 ▲, Contributeur confirmé dès 50 ▲,
        Référence dès 200 ▲.
      </p>
    </section>
  );
}
