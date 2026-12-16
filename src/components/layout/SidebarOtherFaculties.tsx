"use client";

import Link from "next/link";
import { ChevronRight, Globe } from "lucide-react";

import { FacultyMenuRowLabel } from "@/components/faculty/FacultyMenuRow";
import { useFacultyMenu } from "@/components/faculty/use-faculty-menu";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";

/**
 * "Autres facultés" under "Abonnement" in the phone drawer (< 768px, cross-faculty part 2):
 * the same rows as the top bar switcher, which only shows from 768px.
 */
export function SidebarOtherFaculties() {
  const { show, mine, visit, hrefFor, isCurrent, travelOnClick } = useFacultyMenu();
  const { setOpenMobile } = useSidebar();
  if (!show) return null;

  return (
    <Collapsible asChild className="group/collapsible md:hidden">
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton className="h-10 rounded-xl px-3 text-sidebar-foreground/80">
            <Globe className="text-qroc" />
            <span>Autres facultés</span>
            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <SidebarMenuSub>
            {[...mine, ...visit].map((row) => {
              const active = isCurrent(row);
              return (
                <SidebarMenuSubItem key={row.level.facultyYearId}>
                  <SidebarMenuSubButton asChild isActive={active} className="h-9 rounded-lg">
                    <Link href={hrefFor(row)} aria-current={active ? "true" : undefined} onClick={(e) => {
                        travelOnClick(row)(e);
                        setOpenMobile(false);
                      }}
                    >
                      <FacultyMenuRowLabel row={row} />
                      {row.level.via === "visit" && <span className="text-[0.6875rem] text-muted-foreground">visite</span>}
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              );
            })}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  );
}
