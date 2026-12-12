import { MessageCircleOff } from "lucide-react";
import { Suspense } from "react";

import { MyCommentsList } from "@/components/discussion/MyCommentsList";
import { ReputationCard } from "@/components/discussion/ReputationCard";
import { Skeleton } from "@/components/ui/skeleton";
import { requireUser } from "@/server/auth";
import { commentsEnabledFor } from "@/server/comments";
import { listMyComments } from "@/server/discussion";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";

export const generateMetadata = facultyMetadata("Mes commentaires");

type Props = PageProps<"/[faculty]/comments">;

export default function MyCommentsPage({ params }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Mes commentaires</h1>
        <p className="text-sm text-muted-foreground">Tes commentaires et réponses sur les questions de cette faculté.</p>
      </header>
      <Suspense fallback={<MyCommentsSkeleton />}>
        <MyCommentsContent params={params} />
      </Suspense>
    </div>
  );
}

// Data loading outside the component (the current time is read per request)
async function loadPage(params: Props["params"]) {
  const [{ faculty: slug }, user] = await Promise.all([params, requireUser()]);
  const [faculty, enabled] = await Promise.all([resolveFaculty(slug), commentsEnabledFor(user.id)]);
  const data = enabled ? await listMyComments(user.id, faculty.slug, faculty.id) : null;
  return { faculty, data, now: Date.now() };
}

async function MyCommentsContent({ params }: { params: Props["params"] }) {
  const { faculty, data, now } = await loadPage(params);
  if (!data) {
    return (
      <div className="grid justify-items-center gap-2 rounded-2xl border border-dashed px-6 py-10 text-center">
        <MessageCircleOff className="size-7 text-muted-foreground" aria-hidden="true" />
        <p className="text-sm text-muted-foreground">Les commentaires ne sont pas encore ouverts pour ton compte.</p>
      </div>
    );
  }
  return (
    <>
      <ReputationCard ups={data.ups} total={data.total} facultyName={faculty.name} />
      <MyCommentsList data={data} now={now} />
    </>
  );
}

function MyCommentsSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement de tes commentaires…</span>
      <Skeleton className="h-28 w-full rounded-2xl" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-32 w-full rounded-2xl" />
      ))}
    </div>
  );
}
