"use client";

import Link from "next/link";
import { FolderTree } from "lucide-react";
import { useOptimistic, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { moveModuleAction } from "@/actions/admin/modules";
import { CopyStructureButton } from "@/components/admin/structure/CopyStructureDialog";
import { ModulePane } from "@/components/admin/structure/ModulePane";
import { ModuleTree } from "@/components/admin/structure/ModuleTree";
import { useFaculty } from "@/components/faculty/FacultyProvider";
import { LinkPendingLabel } from "@/components/shared/LinkPending";
import { Card } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { applyOrder, moveItem, type MoveDirection } from "@/lib/admin/reorder";
import { cn } from "@/lib/utils";
import type { AdminModule, AdminYearTree } from "@/types/admin-structure";

const DESKTOP = "(min-width: 1024px)";

/**
 * "Modules et cours" tab: year chips, the year's modules on the left, the open
 * module's courses on the right (stacked below 1024px). The open module is kept
 * in the URL (`module=`) without a server round trip.
 */
export function ModulesEditor({ tree, initialModuleId }: { tree: AdminYearTree; initialModuleId: string | undefined }) {
  const [modules, setOptimistic] = useOptimistic(tree.modules, applyOrder<AdminModule>);
  const [, startMove] = useTransition();
  const [chosenId, setChosenId] = useState(initialModuleId);
  const paneRef = useRef<HTMLDivElement>(null);
  // A deleted or unknown module falls back to the first one
  const selected = modules.find((m) => m.id === chosenId) ?? modules[0] ?? null;
  const { slug: faculty } = useFaculty();

  function select(id: string, scroll = true) {
    setChosenId(id);
    const params = new URLSearchParams(window.location.search);
    params.set("module", id);
    window.history.replaceState(null, "", `?${params.toString()}`);
    if (scroll && !window.matchMedia(DESKTOP).matches) {
      requestAnimationFrame(() => paneRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  function moveModule(module: AdminModule, direction: MoveDirection) {
    startMove(async () => {
      setOptimistic(moveItem(modules, module.id, direction));
      const result = await moveModuleAction({ faculty, id: module.id, direction });
      if (!result.success) toast.error(result.error);
    });
  }

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <CopyStructureButton />
      </div>
      <nav aria-label="Année d'étude" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {tree.years.map((y) => {
          const active = y.id === tree.year.id;
          return (
            <Link
              key={y.id}
              href={`?tab=modules&year=${y.slug}`}
              scroll={false}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-sm transition-colors",
                active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
                !y.isActive && !active && "text-muted-foreground",
              )}
            >
              <LinkPendingLabel>
                {y.name}
                {!y.isActive && <span className="sr-only"> (masquée)</span>}
              </LinkPendingLabel>
            </Link>
          );
        })}
      </nav>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(16rem,20rem)_1fr]">
        <ModuleTree
          year={tree.year}
          modules={modules}
          selectedId={selected?.id ?? null}
          onSelect={select}
          onMove={moveModule}
          onCreated={(id) => select(id)}
        />
        <div ref={paneRef} className="scroll-mt-20">
          {selected ? (
            <ModulePane
              key={selected.id}
              module={selected}
              modules={modules}
              courses={tree.courses.filter((c) => c.moduleId === selected.id)}
            />
          ) : (
            <Card className="py-0">
              <Empty className="py-12">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <FolderTree aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>Aucun module</EmptyTitle>
                  <EmptyDescription>Crée un module pour {tree.year.name}, puis ajoute ses cours.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
