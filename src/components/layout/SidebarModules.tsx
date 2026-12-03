"use client";

import { ChevronRight, Layers } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar";
import { useShellData } from "@/components/layout/DashboardShellProvider";
import { useSelectedYear } from "@/hooks/use-selected-year";
import { MODULE_ICON_CLASSES } from "@/lib/navigation";

export function SidebarModules() {
  const { year } = useSelectedYear();
  const { modules } = useShellData();
  const yearModules = modules.filter((m) => m.facultyYearId === year?.id);

  return (
    <SidebarGroup className="min-h-0 flex-1 group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel className="eyebrow px-3">Modules</SidebarGroupLabel>
      <ScrollArea className="min-h-0 flex-1">
        {yearModules.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted-foreground">Aucun module pour cette année.</p>
        ) : (
          <SidebarMenu>
            {yearModules.map((module, index) => (
              <Collapsible key={module.id} asChild className="group/collapsible">
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton className="h-9 rounded-xl px-3 text-sidebar-foreground/80">
                      <Layers className={MODULE_ICON_CLASSES[index % MODULE_ICON_CLASSES.length]} />
                      <span className="truncate">{module.name}</span>
                      <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {module.courses.map((course) => (
                        <SidebarMenuSubItem
                          key={course.id}
                          className="flex h-8 items-center justify-between gap-2 rounded-lg px-2 text-sm text-sidebar-foreground/75"
                        >
                          <span className="truncate">{course.name}</span>
                          <span className="text-xs tabular-nums text-muted-foreground">
                            {course.questionsCount}
                          </span>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            ))}
          </SidebarMenu>
        )}
      </ScrollArea>
    </SidebarGroup>
  );
}
