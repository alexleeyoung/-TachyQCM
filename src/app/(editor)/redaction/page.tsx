import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, CircleCheck, FilePenLine, Flag, Library, type LucideIcon } from "lucide-react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { Badge } from "@/components/ui/badge";
import { WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { editorFacultyPath } from "@/lib/faculty/paths";
import { editorHomeTarget } from "@/lib/faculty/staff";
import { cn } from "@/lib/utils";
import { getStaffFacultyIds, requirePermission, requireStaffUser } from "@/server/auth";
import { getEditorFacultyCards, type EditorFacultyCard } from "@/server/staff";

export const metadata: Metadata = { title: "Mes facultés" };

export default function EditorHomePage() {
  return (
    <Suspense fallback={<WorkHomeSkeleton />}>
      <EditorFaculties />
    </Suspense>
  );
}

/** `/redaction`: the faculties this staff member works on (E2: one → straight in; E3: none → a message). */
async function EditorFaculties() {
  const session = await requirePermission("editor.access");
  const ids = await getStaffFacultyIds(session.id, session.role);
  const [user, cards] = await Promise.all([requireStaffUser(session.id), getEditorFacultyCards(session.id, ids)]);
  const target = editorHomeTarget(cards);
  if (target.kind === "faculty") redirect(editorFacultyPath(target.slug));

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <WorkHomeHeader eyebrow="Gestion des questions" firstName={user.firstName} subtitle="Choisis la faculté dont tu saisis les questions." />
      {target.kind === "none" ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
            <Library className="size-6" aria-hidden="true" />
          </span>
          <p className="font-medium">Aucune faculté ne t&apos;a été attribuée.</p>
          <p className="text-sm text-muted-foreground">Contacte un administrateur.</p>
        </div>
      ) : (
        <WorkSection title="Mes facultés">
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {cards.map((card) => (
              <li key={card.id}>
                <EditorFacultyCardLink card={card} />
              </li>
            ))}
          </ul>
        </WorkSection>
      )}
    </div>
  );
}

function EditorFacultyCardLink({ card }: { card: EditorFacultyCard }) {
  return (
    <Link
      href={editorFacultyPath(card.slug)}
      data-faculty-color={card.color}
      className="group flex h-full flex-col gap-4 rounded-2xl border border-t-4 border-t-faculty bg-card p-5 shadow-card outline-none transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0 dark:shadow-none"
    >
      <div className="flex items-start gap-3">
        <FacultyEmblem faculty={card} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">{card.name}</h2>
            {!card.isActive && <Badge variant="secondary">Masquée</Badge>}
          </div>
          <p className="truncate text-sm text-muted-foreground">{card.fullName}</p>
        </div>
      </div>
      <dl className="grid gap-2 text-sm">
        <Stat icon={FilePenLine} value={card.drafts} label={["brouillon", "brouillons"]} />
        <Stat icon={CircleCheck} value={card.published} label={["question publiée", "questions publiées"]} />
        <Stat icon={Flag} value={card.reports} label={["signalement ouvert", "signalements ouverts"]} className={card.reports > 0 ? "font-semibold text-wrong" : undefined} />
      </dl>
      <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
        Ouvrir
        <LinkPendingIcon className="size-4">
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
        </LinkPendingIcon>
      </span>
    </Link>
  );
}

function Stat({ icon: Icon, value, label, className }: { icon: LucideIcon; value: number; label: readonly [string, string]; className?: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <dt className="sr-only">{label[1]}</dt>
      <dd className={cn("tabular-nums", className)}>
        {value} <span className="text-muted-foreground">{value === 1 ? label[0] : label[1]}</span>
      </dd>
    </div>
  );
}
