import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { LockedSession } from "@/components/sessions/player/LockedSession";
import { PlayerSkeleton } from "@/components/sessions/player/PlayerSkeleton";
import { SessionPlayer } from "@/components/sessions/player/SessionPlayer";
import { requireUser } from "@/server/auth";
import { getPlayerData } from "@/server/player";

export const metadata: Metadata = { title: "Session · TachyQCM" };

export default function SessionPlayerPage({ params, searchParams }: PageProps<"/sessions/[id]">) {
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

async function Player({ params, searchParams }: Pick<PageProps<"/sessions/[id]">, "params" | "searchParams">) {
  const [{ id }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const load = await getPlayerData(user.id, id, parsePosition(query.q));
  if (load.status === "not-found") notFound();
  if (load.status === "locked") return <LockedSession name={load.name} year={load.year} />;
  // A new key when the session is finished: the player starts over in review mode
  return <SessionPlayer key={load.data.session.completedAt ?? "open"} data={load.data} />;
}
