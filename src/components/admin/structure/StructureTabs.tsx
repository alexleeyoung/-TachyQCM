"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

import { Spinner } from "@/components/shared/Spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { STRUCTURE_TABS, type StructureTab } from "@/lib/admin/structure-tabs";

const LABELS: Record<StructureTab, string> = {
  years: "Années",
  modules: "Modules et cours",
  sources: "Sources",
};

/** Tabs kept in the URL (`?tab=sources`); only the active tab's content is rendered by the server. */
export function StructureTabs({ tab, children }: { tab: StructureTab; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function change(next: string) {
    // Each tab keeps its own table state: switching starts clean
    startTransition(() => router.push(next === "years" ? pathname : `${pathname}?tab=${next}`, { scroll: false }));
  }

  return (
    <Tabs value={tab} onValueChange={change} className="gap-4">
      <div className="flex items-center gap-3 overflow-x-auto">
        <TabsList>
          {STRUCTURE_TABS.map((t) => (
            <TabsTrigger key={t} value={t}>
              {LABELS[t]}
            </TabsTrigger>
          ))}
        </TabsList>
        {pending && <Spinner className="size-4 text-muted-foreground" />}
      </div>
      <TabsContent value={tab} className={pending ? "opacity-60 transition-opacity" : undefined}>
        {children}
      </TabsContent>
    </Tabs>
  );
}
