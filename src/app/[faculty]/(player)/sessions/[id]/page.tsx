import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { LockedSession } from "@/components/sessions/player/LockedSession";
import { PlayerSkeleton } from "@/components/sessions/player/PlayerSkeleton";
import { SessionPlayer } from "@/components/sessions/player/SessionPlayer";
import { facultyPath } from "@/lib/faculty/paths";
import { requireUser } from "@/server/auth";
import { facultyMetadata } from "@/server/faculty-metadata";
import { getPlayerData } from "@/server/player";

export const generateMetadata = facultyMetadata("Session");

type Props = PageProps<"/[faculty]/sessions/[id]">;

export default function SessionPlayerPage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<PlayerSkeleton />}>
      <Player params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function parsePosition(value: string | string[] | undefined): number | null {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

async function Player({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [{ faculty, id }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const position = parsePosition(query.q);
  const load = await getPlayerData(user.id, faculty, id, position);
  if (load.status === "not-found") notFound();
  // A session belongs to one faculty: the right URL, same question
  if (load.status === "moved") {
    redirect(`${facultyPath(load.facultySlug, `/sessions/${id}`)}${position ? `?q=${position}` : ""}`);
  }
  if (load.status === "locked") return <LockedSession name={load.name} year={load.year} fromTrial={load.fromTrial} />;
  // A new key when the session is finished: the player starts over in review mode
  return <SessionPlayer key={load.data.session.completedAt ?? "open"} data={load.data} />;
}
