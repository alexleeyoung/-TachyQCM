import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import type { Metadata } from "next";
import { SessionWatch } from "@/components/auth/SessionWatch";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { BottomNav } from "@/components/layout/BottomNav";
import { DashboardShellProvider } from "@/components/layout/DashboardShellProvider";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { PendingContent, PendingProvider } from "@/components/shared/PendingProvider";
import { RememberFaculty } from "@/components/faculty/FacultyColor";
import { TopBar } from "@/components/layout/TopBar";
import { ActivationPopupHost } from "@/components/subscription/activation/ActivationPopupHost";
import { TrialPopupProvider } from "@/components/trial/TrialPopupProvider";
import { isStaff } from "@/lib/auth/roles";
import { ADMIN_FACULTY_COOKIE, adminSwitchTarget, facultyPath } from "@/lib/faculty/paths";
import { accountGone, requireUser } from "@/server/auth";
import { getShellData } from "@/server/dashboard";
import { getActiveFaculties, getUserFacultyIds, resolveFaculty } from "@/server/faculties";
import { LAST_PATH_COOKIE, decodeLastPath, lastPathFor, workAreaFor, type ViewSwitch } from "@/lib/view";
import type { FacultyRef } from "@/types/faculty";

const SIDEBAR_COOKIE = "sidebar_state";

// Student pages are private: never indexed (the public faculty page is /[faculty])
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function StudentLayout({ children, params }: LayoutProps<"/[faculty]">) {
  return (
    <>
      <Suspense fallback={<ShellSkeleton />}>
        <StudentShell params={params}>{children}</StudentShell>
      </Suspense>
      <SessionWatch />
    </>
  );
}

/** Faculties a staff member can open, for their faculty switcher (shown only with more than one). */
async function switcherFaculties(userId: string, role: Parameters<typeof getUserFacultyIds>[1]): Promise<FacultyRef[]> {
  const [ids, active] = await Promise.all([getUserFacultyIds(userId, role), getActiveFaculties()]);
  return active
    .filter((f) => ids.includes(f.id))
    .map(({ id, slug, name, fullName, code, color, emblemKey }) => ({ id, slug, name, fullName, code, color, emblemKey }));
}

// Reads the remembered collapsed/expanded state written by the shadcn sidebar and
// the session in parallel (both read cookies: per request), then the user's shell data.
async function StudentShell({ children, params }: { children: ReactNode; params: LayoutProps<"/[faculty]">["params"] }) {
  // Everything that doesn't depend on something else starts at once: the shell waits only
  // for the user and the faculty, the switcher only for the user.
  const userPromise = requireUser();
  const facultyPromise = params.then((p) => resolveFaculty(p.faculty));
  const [cookieStore, user, faculty, shell, faculties] = await Promise.all([
    cookies(),
    userPromise,
    facultyPromise,
    Promise.all([userPromise, facultyPromise]).then(([u, f]) => getShellData(u.id, f.id))
      // A deleted account still holding a token: signed out instead of crashing
      .then((s) => s ?? accountGone()),
    // Students' "Autres facultés" menu comes from the shell data (visits)
    userPromise.then((u) => (isStaff(u.role) ? switcherFaculties(u.id, u.role) : [])),
  ]);
  const defaultOpen = cookieStore.get(SIDEBAR_COOKIE)?.value !== "false";
  const work = workAreaFor(user.role);
  const rememberedWork = decodeLastPath(cookieStore.get(LAST_PATH_COOKIE.work)?.value);
  const viewSwitch: ViewSwitch | undefined = work
    ? {
        current: "student",
        work,
        studentHref: facultyPath(faculty.slug, "/dashboard"),
        // Admins land in this faculty's panel when they last worked there, else on the faculty cards
        workHref:
          work === "admin"
            ? adminSwitchTarget(lastPathFor(work, rememberedWork), cookieStore.get(ADMIN_FACULTY_COOKIE)?.value, faculty.slug)
            : lastPathFor(work, rememberedWork),
        badge: shell.user.staffBadge,
      }
    : undefined;

  return (
    <DashboardShellProvider data={shell}>
      <RememberFaculty slug={faculty.slug} />
      {/* Payment success: never in the player (other layout), never for staff (count 0) */}
      <ActivationPopupHost />
      {/* Free trial popups (welcome, running, ended); staff get no trial view */}
      <TrialPopupProvider>
        <PendingProvider>
          <SidebarProvider defaultOpen={defaultOpen}>
            <div aria-hidden="true" className="fixed inset-x-0 top-0 z-50 h-0.5 bg-faculty" />
            <AppSidebar />
            <SidebarInset>
              <TopBar viewSwitch={viewSwitch} faculties={faculties} />
              <PendingContent className="flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-10">
                {children}
              </PendingContent>
              <BottomNav />
            </SidebarInset>
          </SidebarProvider>
        </PendingProvider>
      </TrialPopupProvider>
    </DashboardShellProvider>
  );
}
