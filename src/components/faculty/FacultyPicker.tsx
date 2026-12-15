"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BadgeCheck, KeyRound, Search } from "lucide-react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { InterestForm } from "@/components/faculty/InterestForm";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { PICKER_SEARCH_FROM, filterFaculties, levelsSummary } from "@/lib/faculty/labels";
import { facultyPath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PickerFaculty, PickerPersonal } from "@/types/faculty";

interface FacultyPickerProps {
  faculties: PickerFaculty[];
  /** What the picker knows about a logged-in visitor (null when logged out or still loading). */
  personal: PickerPersonal | null;
}

export function FacultyPicker({ faculties, personal }: FacultyPickerProps) {
  const [query, setQuery] = useState("");
  const shown = filterFaculties(faculties, query);
  const continueWith = personal?.continueSlug ? faculties.find((f) => f.slug === personal.continueSlug) : undefined;

  return (
    <div className="grid gap-6">
      {continueWith && <ContinueCard faculty={continueWith} />}
      {faculties.length >= PICKER_SEARCH_FROM && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une faculté"
            aria-label="Rechercher une faculté"
            className="h-12 rounded-xl pl-10"
          />
        </div>
      )}
      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          Aucune faculté ne correspond à « {query} ».
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((f) => (
            <li key={f.id} data-faculty-color={f.color}>
              <FacultyCard
                faculty={f}
                subscribed={personal?.subscribedIds.includes(f.id) ?? false}
                visitBadge={personal?.visitBadges[f.id] ?? null}
                email={personal?.email ?? null}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ContinueCard({ faculty }: { faculty: PickerFaculty }) {
  return (
    <Link
      href={facultyPath(faculty.slug, "/dashboard")}
      data-faculty-color={faculty.color}
      className="group flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-card outline-none transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0 dark:shadow-none"
    >
      <FacultyEmblem faculty={faculty} size="md" />
      <span className="min-w-0 flex-1">
        <span className="eyebrow block">Ta dernière faculté</span>
        <span className="block text-base font-semibold">Continuer avec {faculty.name}</span>
      </span>
      <ArrowRight className="size-5 text-faculty transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}

interface FacultyCardProps {
  faculty: PickerFaculty;
  subscribed: boolean;
  /** "Accès 3A": the same level opened by a subscription in another faculty (never on a hidden one). */
  visitBadge: string | null;
  email: string | null;
}

function FacultyCard({ faculty, subscribed, visitBadge, email }: FacultyCardProps) {
  const open = faculty.levels.length > 0;
  const header = (
    <>
      <div className="flex items-start gap-3">
        <FacultyEmblem faculty={faculty} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">{faculty.name}</h2>
            {subscribed && (
              <Badge variant="outline" className="border-correct/30 bg-correct/10 text-correct">
                <BadgeCheck aria-hidden="true" /> Abonné
              </Badge>
            )}
            {!subscribed && visitBadge && open && (
              <Badge variant="outline" className="border-primary/30 bg-accent-soft text-accent-soft-foreground">
                <KeyRound aria-hidden="true" /> {visitBadge}
              </Badge>
            )}
            {!open && <Badge variant="secondary">Bientôt</Badge>}
          </div>
          <p className="text-sm text-muted-foreground">{faculty.fullName}</p>
        </div>
      </div>
      {open && (
        <dl className="grid gap-1 text-sm">
          <div className="flex gap-1.5">
            <dt className="sr-only">Niveaux ouverts</dt>
            <dd className="font-medium text-faculty">{levelsSummary(faculty.levels)}</dd>
          </div>
          <div className="flex gap-1.5 text-muted-foreground">
            <dt className="sr-only">Contenu</dt>
            <dd className="tabular-nums">
              {plural(faculty.exams, "examen")} · {plural(faculty.questions, "question")}
            </dd>
          </div>
        </dl>
      )}
    </>
  );

  const cardClass =
    "relative grid h-full gap-4 overflow-hidden rounded-2xl border bg-card p-5 shadow-card before:absolute before:inset-x-0 before:top-0 before:h-1 before:bg-faculty dark:shadow-none";

  if (!open) {
    return (
      <div className={cardClass}>
        {header}
        <InterestForm slug={faculty.slug} name={faculty.name} email={email} />
      </div>
    );
  }
  return (
    <Link
      href={facultyPath(faculty.slug)}
      className={cn(
        cardClass,
        "group min-h-11 outline-none transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0",
      )}
    >
      {header}
      <span className="flex items-center gap-1.5 text-sm font-semibold text-faculty">
        Entrer <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </Link>
  );
}
