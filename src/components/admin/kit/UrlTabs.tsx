"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";

import { Spinner } from "@/components/shared/Spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface UrlTabsProps<T extends string> {
  tabs: readonly T[];
  labels: Record<T, string>;
  /** The tab without `?tab=` in the URL. */
  defaultTab: T;
  tab: T;
  /** Params shared by every tab (e.g. `faculty`), kept when switching. */
  keep?: Record<string, string | null>;
  children: React.ReactNode;
}

/** Tabs kept in the URL (`?tab=…`); only the active tab's content is rendered by the server. */
export function UrlTabs<T extends string>({ tabs, labels, defaultTab, tab, keep = {}, children }: UrlTabsProps<T>) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();

  function change(next: string) {
    // Each tab keeps its own state: switching starts clean (except the shared params)
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(keep)) if (value) params.set(key, value);
    if (next !== defaultTab) params.set("tab", next);
    const search = params.toString();
    startTransition(() => router.push(search ? `${pathname}?${search}` : pathname, { scroll: false }));
  }

  return (
    <Tabs value={tab} onValueChange={change} className="gap-4">
      <div className="flex items-center gap-3 overflow-x-auto overflow-y-hidden">
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t} value={t}>
              {labels[t]}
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
