import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { ProfileComments } from "@/components/profile/ProfileComments";
import { ProfileHeader } from "@/components/profile/ProfileHeader";
import { ProfilePageSkeleton } from "@/components/profile/ProfilePageSkeleton";
import { ProfileStatsRow } from "@/components/profile/ProfileStatsRow";
import { isHandle } from "@/lib/profile/rules";
import { first } from "@/lib/sessions/url";
import { requireUser } from "@/server/auth";
import { getFacultyBySlug, resolveFaculty } from "@/server/faculties";
import { pageTitle } from "@/server/faculty-metadata";
import { canSeeProfiles, getProfilePage, profileTitleName } from "@/server/profiles";

type Props = PageProps<"/[faculty]/profil/[handle]">;

/** "Amine Benali · Alger · TachyQCM" (only for someone allowed to see the profile; noindex from the layout). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ faculty: slug, handle }, user] = await Promise.all([params, requireUser()]);
  const faculty = await getFacultyBySlug(slug);
  if (!faculty || !isHandle(handle) || !(await canSeeProfiles(user, faculty.id))) return { title: pageTitle("Profil", faculty?.name) };
  return { title: pageTitle((await profileTitleName(handle)) ?? "Profil", faculty.name) };
}

export default function ProfilePage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-6">
      <Suspense fallback={<ProfilePageSkeleton />}>
        <ProfileContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function loadPage(params: Props["params"], searchParams: Props["searchParams"]) {
  const [{ faculty: slug, handle }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const faculty = await resolveFaculty(slug);
  if (!isHandle(handle)) notFound();
  const sort = first(query.sort) === "recent" ? "recent" : "top";
  const profile = await getProfilePage(user, faculty.id, handle, sort);
  if (!profile) notFound();
  return { faculty, profile, now: Date.now() };
}

async function ProfileContent({ params, searchParams }: { params: Props["params"]; searchParams: Props["searchParams"] }) {
  const { profile, now } = await loadPage(params, searchParams);
  return (
    <>
      <ProfileHeader profile={profile} />
      <ProfileStatsRow stats={profile.stats} />
      <ProfileComments
        key={profile.sort}
        handle={profile.handle}
        name={profile.name}
        mine={profile.mine}
        sort={profile.sort}
        initial={profile.firstPage}
        now={now}
      />
    </>
  );
}
