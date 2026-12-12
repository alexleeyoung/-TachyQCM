import { Lock, MessageCircleOff } from "lucide-react";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DiscussionView } from "@/components/discussion/DiscussionView";
import { FacultyLink } from "@/components/faculty/FacultyLink";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/auth";
import { getDiscussion } from "@/server/discussion";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";

export const generateMetadata = facultyMetadata("Discussion");

type Props = PageProps<"/[faculty]/questions/[id]/discussion">;

export default function DiscussionPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<DiscussionSkeleton />}>
      <DiscussionContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function DiscussionContent({ params, searchParams }: Props) {
  const [{ faculty: slug, id }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const faculty = await resolveFaculty(slug);
  const outcome = await getDiscussion(user.id, faculty.id, id);
  if (outcome.status === "not-found") notFound();
  if (outcome.status !== "ok") return <Unavailable disabled={outcome.status === "disabled"} />;
  const comment = typeof query.comment === "string" ? query.comment.slice(0, 40) : null;
  return <DiscussionView data={outcome.data} focusId={comment} />;
}

/** No spoilers: never the correction of a question the student hasn't been corrected on. */
function Unavailable({ disabled }: { disabled: boolean }) {
  const Icon = disabled ? MessageCircleOff : Lock;
  return (
    <div className="mx-auto grid w-full max-w-lg justify-items-center gap-3 rounded-2xl border border-dashed px-6 py-10 text-center">
      <Icon className="size-7 text-muted-foreground" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-balance">
        {disabled ? "Les commentaires ne sont pas encore ouverts pour ton compte" : "Réponds d'abord à cette question dans une session"}
      </h1>
      {!disabled && (
        <p className="text-sm text-muted-foreground text-pretty">
          La discussion montre la correction : elle s&apos;ouvre une fois que tu as été corrigé sur cette question, dans une de tes sessions
          d&apos;une année encore ouverte.
        </p>
      )}
      <Button asChild variant="outline" size="sm">
        <FacultyLink href="/dashboard">Retour au tableau de bord</FacultyLink>
      </Button>
    </div>
  );
}

function DiscussionSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5" aria-busy="true">
      <span className="sr-only">Chargement de la discussion…</span>
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-72 w-full rounded-2xl" />
      <Skeleton className="h-48 w-full rounded-2xl" />
    </div>
  );
}
