import { Suspense } from "react";
import { ContinueSessions } from "@/components/dashboard/ContinueSessions";
import { EmailVerificationBanner } from "@/components/dashboard/EmailVerificationBanner";
import { BodyColumns, DashboardBodySkeleton, DashboardPageFrame } from "@/components/dashboard/DashboardLayout";
import { Greeting, GreetingSkeleton } from "@/components/dashboard/Greeting";
import { NewSessionCards } from "@/components/dashboard/NewSessionCards";
import { QuickStats } from "@/components/dashboard/QuickStats";
import { SubscriptionsCard } from "@/components/dashboard/SubscriptionsCard";
import { WeakestCourses } from "@/components/dashboard/WeakestCourses";
import { NoActiveYearCard } from "@/components/dashboard/NoActiveYearCard";
import { resolveYear } from "@/lib/years";
import { getAccessibleFacultyYearIds } from "@/server/access";
import { requireUser } from "@/server/auth";
import { getContinueSessions, getDashboardStats, getShellData, getWeakestCourses } from "@/server/dashboard";
import { getDefaultFaculty } from "@/server/faculties";

type SearchParams = PageProps<"/dashboard">["searchParams"];

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <DashboardPageFrame>
      <Suspense fallback={<GreetingSkeleton />}>
        <DashboardGreeting searchParams={searchParams} />
      </Suspense>
      <EmailVerificationBanner />
      <NewSessionCards />
      <Suspense fallback={<DashboardBodySkeleton />}>
        <DashboardBody searchParams={searchParams} />
      </Suspense>
    </DashboardPageFrame>
  );
}

// requireUser() reads the session cookie, so the render is per request: the data is
// per user and reads the current time, never prerendered or cached across users.
// getShellData / getAccessibleFacultyYearIds are cached per request (shared with the layout).
async function loadContext(searchParams: SearchParams) {
  // TODO(faculty-2): the faculty comes from the URL
  const [{ year: slug }, user, faculty] = await Promise.all([searchParams, requireUser(), getDefaultFaculty()]);
  const userId = user.id;
  const [shell, accessibleYearIds] = await Promise.all([
    getShellData(userId, faculty.id),
    getAccessibleFacultyYearIds(userId, faculty.id),
  ]);
  // The URL is only a request: validated against the accessible years
  const year = resolveYear(shell.years, typeof slug === "string" ? slug : undefined) ?? null;
  return { userId, facultyId: faculty.id, shell, accessibleYearIds, year, now: Date.now() };
}

async function DashboardGreeting({ searchParams }: { searchParams: SearchParams }) {
  const { shell, year, now } = await loadContext(searchParams);
  return <Greeting firstName={shell.user.firstName} yearName={year?.name ?? null} now={now} />;
}

async function DashboardBody({ searchParams }: { searchParams: SearchParams }) {
  const { userId, facultyId, shell, accessibleYearIds, year, now } = await loadContext(searchParams);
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

