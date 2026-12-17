import { Suspense } from "react";
import { after } from "next/server";
import { ContinueSessions } from "@/components/dashboard/ContinueSessions";
import { EmailVerificationBanner } from "@/components/dashboard/EmailVerificationBanner";
import { BodyColumns, DashboardBodySkeleton, DashboardPageFrame } from "@/components/dashboard/DashboardLayout";
import { Greeting, GreetingSkeleton } from "@/components/dashboard/Greeting";
import { NewSessionCards } from "@/components/dashboard/NewSessionCards";
import { QuickStats } from "@/components/dashboard/QuickStats";
import { SubscriptionsCard } from "@/components/dashboard/SubscriptionsCard";
import { WeakestCourses } from "@/components/dashboard/WeakestCourses";
import { NewExamsBanner } from "@/components/dashboard/NewExamsBanner";
import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { shouldTouchVisit } from "@/lib/faculty/new-exams";
import { resolveYear } from "@/lib/years";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { accountGone, requireUser } from "@/server/auth";
import {
  getContinueSessions,
  getDashboardStats,
  getNewExamsSince,
  getShellData,
  getWeakestCourses,
  touchFacultyVisit,
} from "@/server/dashboard";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";

type Props = PageProps<"/[faculty]/dashboard">;
type Input = Pick<Props, "params" | "searchParams">;

export const generateMetadata = facultyMetadata("Tableau de bord");

export default function DashboardPage({ params, searchParams }: Props) {
  return (
    <DashboardPageFrame>
      <Suspense fallback={<GreetingSkeleton />}>
        <DashboardGreeting params={params} searchParams={searchParams} />
      </Suspense>
      <Suspense fallback={null}>
        <DashboardNewExams params={params} searchParams={searchParams} />
      </Suspense>
      <EmailVerificationBanner />
      <NewSessionCards />
      <Suspense fallback={<DashboardBodySkeleton />}>
        <DashboardBody params={params} searchParams={searchParams} />
      </Suspense>
      <SiteFooter className="max-w-none px-0" />
    </DashboardPageFrame>
  );
}

// requireUser() reads the session cookie, so the render is per request: the data is
// per user and reads the current time, never prerendered or cached across users.
// The user and the faculty are resolved together, then the shell and the access list
// (both cached per request, shared with the layout).
async function loadContext({ params, searchParams }: Input) {
  const [faculty, { year: slug }, user] = await Promise.all([
    params.then((p) => resolveFaculty(p.faculty)),
    searchParams,
    requireUser(),
  ]);
  const userId = user.id;
  const [shell, accessibleYearIds] = await Promise.all([
    getShellData(userId, faculty.id).then((s) => s ?? accountGone()),
    getAccessibleFacultyYearIds(userId, faculty.id),
  ]);
  // The URL is only a request: validated against the accessible years
  const year = resolveYear(shell.years, typeof slug === "string" ? slug : undefined) ?? null;
  return { userId, facultyId: faculty.id, shell, accessibleYearIds, year, now: Date.now() };
}

async function DashboardGreeting(input: Input) {
  const { shell, year, now } = await loadContext(input);
  return <Greeting firstName={shell.user.firstName} yearName={year?.name ?? null} now={now} />;
}

/**
 * "Nouveau à Alger" (I3). Its own boundary with no fallback: nothing shows while it loads,
 * so the page never shifts for a banner most visits don't have. The visit date moves
 * forward after the response (at most once an hour), so the banner shows on this visit.
 */
async function DashboardNewExams(input: Input) {
  const { userId, facultyId, accessibleYearIds } = await loadContext(input);
  const { banner, lastSeenAt } = await getNewExamsSince(userId, facultyId, accessibleYearIds);
  if (shouldTouchVisit(lastSeenAt, new Date())) after(() => touchFacultyVisit(userId, facultyId));
  // Always rendered (even empty) so a re-render of the page keeps the banner already shown
  return <NewExamsBanner banner={banner} />;
}

async function DashboardBody(input: Input) {
  const { userId, facultyId, shell, accessibleYearIds, year, now } = await loadContext(input);
  const [sessions, stats, weakestCourses] = await Promise.all([
    getContinueSessions(userId, facultyId, year?.id ?? null, accessibleYearIds),
    year ? getDashboardStats(userId, year.id) : null,
    year ? getWeakestCourses(userId, year.id) : null,
  ]);

  return (
    <BodyColumns
      main={
        <>
          <ContinueSessions sessions={sessions} now={now} />
          {weakestCourses && year ? <WeakestCourses courses={weakestCourses} yearSlug={year.slug} /> : <NoActiveYearCard />}
        </>
      }
      side={
        <>
          {stats && <QuickStats stats={stats} />}
          <SubscriptionsCard subscriptions={shell.subscriptions} />
        </>
      }
    />
  );
}
