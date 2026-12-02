import { Sidebar, SidebarContent, SidebarFooter, SidebarRail } from "@/components/ui/sidebar";
import { SidebarModules } from "@/components/layout/SidebarModules";
import { SidebarNav } from "@/components/layout/SidebarNav";
import { SubscriptionStatus } from "@/components/layout/SubscriptionStatus";

export function AppSidebar() {
  return (
    <Sidebar collapsible="icon">
      <SidebarContent className="overflow-hidden">
        <SidebarNav />
        <SidebarModules />
      </SidebarContent>
      <SidebarFooter>
        <SubscriptionStatus />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
