import { Suspense } from "react";

import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { FavoritesView } from "@/components/favorites/FavoritesView";
import { FavoritesSkeleton } from "@/components/favorites/FavoritesSkeleton";
import { favoritesStateFromParams, favoritesStepFromParams } from "@/lib/favorites";
import { resolveYear } from "@/lib/years";
import { accountGone, requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { listFavorites } from "@/server/favorites";

export const generateMetadata = facultyMetadata("Favoris");

type Props = PageProps<"/[faculty]/favorites">;

export default function FavoritesPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Favoris</h1>
        <p className="text-sm text-muted-foreground">Les questions que tu as gardées avec ⭐ pendant tes sessions.</p>
      </header>
      <Suspense fallback={<FavoritesSkeleton />}>
        <FavoritesContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// The URL is only a request: the year is validated against the accessible ones (getShellData is
// cached per request, shared with the layout). The current time is read per request here.
async function loadPage({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const [faculty, query, user] = await Promise.all([params.then((p) => resolveFaculty(p.faculty)), searchParams, requireUser()]);
  const shell = (await getShellData(user.id, faculty.id)) ?? accountGone();
  const year = resolveYear(shell.years, typeof query.year === "string" ? query.year : undefined) ?? null;
  const data = year ? await listFavorites(user.id, year.id) : null;
  return { query, year, data, now: Date.now() };
}

async function FavoritesContent(input: Pick<Props, "params" | "searchParams">) {
  const { query, year, data, now } = await loadPage(input);
  if (!year || !data) return <NoActiveYearCard />;
  // A new year (sidebar year card) remounts the page on its module cards with fresh filters
  const initial = favoritesStateFromParams(query, data.modules);
  return (
    <FavoritesView
      key={year.id}
      data={data}
      yearId={year.id}
      yearSlug={year.slug}
      initial={initial}
      initialStep={favoritesStepFromParams(query, initial)}
      now={now}
    />
  );
}
