import { SidebarTrigger } from "@/components/ui/sidebar";
import { FacultyLogo } from "@/components/faculty/FacultyLogo";
import { FacultySwitcher, StudentFacultySwitcher } from "@/components/faculty/FacultySwitcher";
import { VisitChip } from "@/components/faculty/VisitChip";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { TrialChip } from "@/components/trial/TrialChip";
import { UserMenu } from "@/components/layout/UserMenu";
import { ViewSwitcher } from "@/components/layout/ViewSwitcher";
import type { ViewSwitch } from "@/lib/view";
import type { FacultyRef } from "@/types/faculty";

interface TopBarProps {
  /** Only given for staff: students never receive the view switcher. */
  viewSwitch?: ViewSwitch;
  /** Staff: faculties they can open (switcher with more than one). Students' menu comes from the shell data. */
  faculties: FacultyRef[];
}

export function TopBar({ viewSwitch, faculties }: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-border/60 bg-background/75 px-3 backdrop-blur-xl max-[359px]:gap-1 max-[359px]:px-2 md:px-6">
      <SidebarTrigger className="text-muted-foreground hover:text-foreground" />
      {/* Staff with a faculty switcher: its emblem names the faculty on phones (keeps the bar within 375px).
          Students' switcher starts at 768px, so their faculty name stays. */}
      <FacultyLogo facultyFromSm={!!viewSwitch && faculties.length > 1} />
      <VisitChip />
      <div className="ml-auto flex items-center gap-1.5 max-[359px]:gap-1 sm:gap-2">
        {/* Free trial countdown (students, from 640px; phones: in the user menu) */}
        <TrialChip />
        {/* Staff on phones: the view switch and the theme move into the user menu (keeps 375px) */}
        {viewSwitch && (
          <div className="hidden sm:contents">
            <ViewSwitcher {...viewSwitch} />
          </div>
        )}
        {viewSwitch ? faculties.length > 1 && <FacultySwitcher faculties={faculties} /> : <StudentFacultySwitcher />}
        <NotificationBell />
        <ThemeToggle className={viewSwitch ? "max-sm:hidden" : undefined} />
        <UserMenu viewSwitch={viewSwitch} />
      </div>
    </header>
  );
}
