import { Sidebar, SidebarContent, SidebarFooter, SidebarRail } from "@/components/ui/sidebar";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { SidebarYearCard } from "@/components/layout/SidebarYearCard";

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarContent>
        <SidebarNav />
      </SidebarContent>
      <SidebarFooter>
        <SidebarYearCard />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
