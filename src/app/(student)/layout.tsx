import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { BottomNav } from "@/components/layout/BottomNav";
import { DashboardShellProvider } from "@/components/layout/DashboardShellProvider";
import { ShellSkeleton } from "@/components/layout/ShellSkeleton";
import { PendingContent, PendingProvider } from "@/components/shared/PendingProvider";
import { TopBar } from "@/components/layout/TopBar";
import { getCurrentUserId } from "@/server/auth";
import { getShellData } from "@/server/dashboard";

const SIDEBAR_COOKIE = "sidebar_state";

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <StudentShell>{children}</StudentShell>
    </Suspense>
  );
}

// Reads the remembered collapsed/expanded state written by the shadcn sidebar,
// then the user's shell data (per request: the cookie read makes it dynamic).
async function StudentShell({ children }: { children: ReactNode }) {
  // Keep cookies() first: it marks the shell dynamic before getCurrentUserId()
  // runs, which throws during the production prerender until Auth.js exists.
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get(SIDEBAR_COOKIE)?.value !== "false";
  const shell = await getShellData(await getCurrentUserId());

  return (
    <DashboardShellProvider data={shell}>
      <PendingProvider>
        <SidebarProvider defaultOpen={defaultOpen}>
          <AppSidebar />
          <SidebarInset>
            <TopBar />
            <PendingContent className="flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-10">
              {children}
            </PendingContent>
            <BottomNav />
          </SidebarInset>
        </SidebarProvider>
      </PendingProvider>
    </DashboardShellProvider>
  );
}
