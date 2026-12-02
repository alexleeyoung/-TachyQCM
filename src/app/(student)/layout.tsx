import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/layout/AppSidebar";
import { BottomNav } from "@/components/layout/BottomNav";
import { DashboardShellProvider } from "@/components/layout/DashboardShellProvider";
import { TopBar } from "@/components/layout/TopBar";
import { getCurrentUserId } from "@/server/auth";
import { getShellData } from "@/server/dashboard";

const SIDEBAR_COOKIE = "sidebar_state";

export default function StudentLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <StudentShell>{children}</StudentShell>
    </Suspense>
  );
}

// Reads the remembered collapsed/expanded state written by the shadcn sidebar,
// then the user's shell data (per request: the cookie read makes it dynamic).
async function StudentShell({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const defaultOpen = cookieStore.get(SIDEBAR_COOKIE)?.value !== "false";
  const shell = await getShellData(await getCurrentUserId());

  return (
    <DashboardShellProvider data={shell}>
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppSidebar />
        <SidebarInset>
          <TopBar />
          <div className="flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] md:px-8 md:pt-8 md:pb-10">
            {children}
          </div>
          <BottomNav />
        </SidebarInset>
      </SidebarProvider>
    </DashboardShellProvider>
  );
}

function ShellFallback() {
  return (
    <div className="flex min-h-svh">
      <div className="hidden w-64 shrink-0 border-r bg-sidebar lg:block" />
      <div className="flex-1">
        <div className="h-16 border-b" />
      </div>
    </div>
  );
}
