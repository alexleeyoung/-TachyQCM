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
import { useSelectedYear } from "@/hooks/use-selected-year";
import { modules } from "@/lib/mock-data";

export function SidebarModules() {
  const { year } = useSelectedYear();
  const yearModules = modules.filter((m) => m.studyYearId === year?.id);

  return (
    <SidebarGroup className="min-h-0 flex-1 group-data-[collapsible=icon]:hidden">
      <SidebarGroupLabel>Modules</SidebarGroupLabel>
      <ScrollArea className="min-h-0 flex-1">
        {yearModules.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted-foreground">Aucun module pour cette année.</p>
        ) : (
          <SidebarMenu>
            {yearModules.map((module) => (
              <Collapsible key={module.id} asChild className="group/collapsible">
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton>
                      <Layers />
                      <span className="truncate">{module.name}</span>
                      <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {module.courses.map((course) => (
                        <SidebarMenuSubItem
                          key={course.id}
                          className="flex h-7 items-center justify-between gap-2 px-2 text-sm text-sidebar-foreground/80"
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
