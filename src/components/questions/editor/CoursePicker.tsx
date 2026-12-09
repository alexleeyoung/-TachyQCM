"use client";

import { Check, ChevronsUpDown, MessageSquarePlus, Plus } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { createCoursesAction } from "@/actions/admin/modules";
import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { RequestCourseDialog } from "@/components/work/requests/RequestDialogs";
import { cleanName, nameKey } from "@/lib/admin/courses";
import { normalizeSearch, searchTerms } from "@/lib/sessions/exam-filters";
import { cn } from "@/lib/utils";
import type { EditorCourse } from "@/types/admin-questions";

interface CoursePickerProps {
  id: string;
  faculty: string;
  moduleId: string;
  moduleName: string;
  courses: EditorCourse[];
  value: string;
  invalid: boolean;
  disabled: boolean;
  /** Admins only (structure.manage). */
  canCreate: boolean;
  onChange: (courseId: string) => void;
  onCreated: (course: EditorCourse) => void;
}

/** Course of the exam's module, searchable; "+ Nouveau cours" creates one inline. */
export function CoursePicker(props: CoursePickerProps) {
  const { courses, value } = props;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [creating, startCreate] = useTransition();
  const [requesting, setRequesting] = useState<string | null>(null);
  const selected = courses.find((c) => c.id === value);
  const typed = cleanName(search);
  const exists = courses.some((c) => nameKey(c.name) === nameKey(typed));

  function pick(id: string) {
    props.onChange(id);
    setOpen(false);
    setSearch("");
  }

  function create() {
    startCreate(async () => {
      const result = await createCoursesAction({ faculty: props.faculty, moduleId: props.moduleId, names: [typed] });
      if (!result.success) return void toast.error(result.error);
      const course = { id: result.data.ids[0], name: typed, questionsCount: 0 };
      props.onCreated(course);
      pick(course.id);
      toast.success(`Cours « ${typed} » créé dans ${props.moduleName}.`);
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={props.id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={props.invalid || undefined}
          disabled={props.disabled}
          className={cn("w-full justify-between font-normal", !selected && "text-muted-foreground", props.invalid && "border-destructive")}
        >
          <span className="truncate">{selected?.name ?? `Choisis un cours de ${props.moduleName}`}</span>
          <ChevronsUpDown className="opacity-50" aria-hidden="true" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-72 p-0">
        {/* Accent- and case-insensitive, every word must appear ("cardiaque insuf" finds "Insuffisance cardiaque") */}
        <Command filter={(item, query) => (searchTerms(query).every((t) => normalizeSearch(item).includes(t)) ? 1 : 0)}>
          <CommandInput placeholder="Rechercher un cours…" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>Aucun cours trouvé.</CommandEmpty>
            <CommandGroup heading={`${props.moduleName} · les plus utilisés d'abord`}>
              {courses.map((c) => (
                <CommandItem key={c.id} value={`${c.name} ${c.id}`} onSelect={() => pick(c.id)}>
                  <Check className={cn(c.id === value ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                  <span className="flex-1 truncate">{c.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{c.questionsCount}</span>
                </CommandItem>
              ))}
            </CommandGroup>
            {props.canCreate && typed.length >= 2 && !exists && (
              <CommandGroup forceMount>
                <CommandItem forceMount value={`__create__ ${typed}`} onSelect={create} disabled={creating}>
                  <Plus aria-hidden="true" /> Nouveau cours « {typed} »
                </CommandItem>
              </CommandGroup>
            )}
            {/* Sub admins can't create a course: they ask an admin for it (T3) */}
            {!props.canCreate && !exists && (
              <CommandGroup forceMount>
                <CommandItem
                  forceMount
                  value={`__request__ ${typed}`}
                  onSelect={() => {
                    setOpen(false);
                    setRequesting(typed);
                  }}
                >
                  <MessageSquarePlus aria-hidden="true" />
                  {typed.length >= 2 ? `Demander le cours « ${typed} » à un admin` : "Cours manquant ? Demande-le à un admin"}
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
      {!props.canCreate && (
        <RequestCourseDialog faculty={props.faculty} moduleId={props.moduleId} moduleName={props.moduleName} name={requesting} onClose={() => setRequesting(null)} />
      )}
    </Popover>
  );
}
