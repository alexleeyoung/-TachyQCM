import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CreditCard,
  FilePenLine,
  Flag,
  LayoutDashboard,
  Layers,
  Pencil,
  ScrollText,
  Users,
  type LucideIcon,
} from "lucide-react";

import { RowMenu } from "@/components/admin/kit/RowControls";
import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { SoonBadge } from "@/components/work/WorkHome";
import { Badge } from "@/components/ui/badge";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { adminFacultyPath, ADMIN_ROOT, facultyAdminPagePath } from "@/lib/faculty/paths";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FacultyCard as FacultyCardData } from "@/types/admin-faculties";

const CARD_LINK =
  "group flex h-full flex-col gap-4 rounded-2xl border border-t-4 border-t-faculty bg-card p-5 shadow-card outline-none transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0 dark:shadow-none";

/** "Continuer avec …": the faculty this admin worked in last. */
export function ContinueFacultyCard({ faculty }: { faculty: FacultyCardData }) {
  return (
    <Link
      href={adminFacultyPath(faculty.slug)}
      data-faculty-color={faculty.color}
      className="group flex items-center gap-4 rounded-2xl border bg-card p-4 shadow-card outline-none transition-[translate,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring motion-reduce:hover:translate-y-0 dark:shadow-none"
    >
      <FacultyEmblem faculty={faculty} size="md" />
      <span className="min-w-0 flex-1">
        <span className="eyebrow block">Ta dernière faculté</span>
        <span className="block text-base font-semibold">Continuer avec {faculty.name}</span>
      </span>
      <LinkPendingIcon className="size-5">
        <ArrowRight className="size-5 text-faculty transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
      </LinkPendingIcon>
    </Link>
  );
}

/** One faculty on `/admin`: what is open, the content and what waits. `manage`: the ⋮ menu (faculties.manage). */
export function FacultyAdminCard({ faculty, manage = false }: { faculty: FacultyCardData; manage?: boolean }) {
  return (
    <div className="relative h-full">
      <FacultyCardLink faculty={faculty} />
      {manage && (
        // Outside the link (no interactive element inside an <a>), over its top-right corner
        <div className="absolute top-3 right-3">
          <RowMenu name={faculty.name}>
            <DropdownMenuItem asChild>
              <Link href={`${facultyAdminPagePath(faculty.id)}?edit=1`}>
                <Pencil /> Modifier
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href={facultyAdminPagePath(faculty.id)}>
                <LayoutDashboard /> Page de la faculté
              </Link>
            </DropdownMenuItem>
          </RowMenu>
        </div>
      )}
    </div>
  );
}

function FacultyCardLink({ faculty }: { faculty: FacultyCardData }) {
  return (
    <Link href={adminFacultyPath(faculty.slug)} data-faculty-color={faculty.color} className={cn(CARD_LINK, !faculty.isActive && "opacity-80")}>
      <div className="flex items-start gap-3 pr-8">
        <FacultyEmblem faculty={faculty} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold tracking-tight">{faculty.name}</h2>
            {!faculty.isActive && <Badge variant="secondary">Masquée</Badge>}
          </div>
          <p className="text-sm font-medium text-faculty">{faculty.levelsLabel || "Aucune année ouverte"}</p>
          {faculty.hiddenLevels > 0 && (
            <p className="text-xs text-muted-foreground">
              + {faculty.hiddenLevels} année{faculty.hiddenLevels > 1 ? "s masquées" : " masquée"}
            </p>
          )}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <Stat icon={BookOpenCheck} label={["question publiée", "questions publiées"]} value={faculty.published} />
        <Stat icon={FilePenLine} label={["brouillon", "brouillons"]} value={faculty.drafts} />
        <Stat icon={Users} label={["abonné actif", "abonnés actifs"]} value={faculty.activeSubscribers} />
        <Stat
          icon={CreditCard}
          label={["reçu en attente", "reçus en attente"]}
          value={faculty.pendingReceipts}
          className={faculty.pendingReceipts > 0 ? "font-semibold text-wrong" : undefined}
        />
      </dl>

      {faculty.openReports > 0 && (
        <p className="flex items-center gap-2 text-sm">
          <Flag className={cn("size-4 shrink-0", faculty.wrongAnswerReports > 0 ? "text-wrong" : "text-muted-foreground")} aria-hidden="true" />
          <span>
            {plural(faculty.openReports, "signalement")} ouvert{faculty.openReports > 1 ? "s" : ""}
            {faculty.wrongAnswerReports > 0 && (
              <span className="font-semibold text-wrong">
                {" "}
                · {faculty.wrongAnswerReports} réponse{faculty.wrongAnswerReports > 1 ? "s fausses" : " fausse"}
              </span>
            )}
          </span>
        </p>
      )}

      {faculty.interested !== null && (
        <p className="text-sm text-muted-foreground">
          {faculty.interested === 0
            ? "Personne n'attend encore l'ouverture"
            : `${plural(faculty.interested, "personne")} intéressée${faculty.interested > 1 ? "s" : ""}`}
        </p>
      )}

      <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
        Ouvrir
        <LinkPendingIcon className="size-4">
          <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
        </LinkPendingIcon>
      </span>
    </Link>
  );
}

interface StatProps {
  icon: LucideIcon;
  /** [singular, plural]: "1 brouillon", "3 brouillons" (same rule as `plural` in format.ts). */
  label: readonly [string, string];
  value: number;
  className?: string;
}

function Stat({ icon: Icon, label, value, className }: StatProps) {
  const [one, many] = label;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <dt className="sr-only">{many}</dt>
      <dd className={cn("tabular-nums", className)}>
        {value} <span className="text-muted-foreground">{value === 1 ? one : many}</span>
      </dd>
    </div>
  );
}

interface GlobalLink {
  icon: LucideIcon;
  label: string;
  description: string;
  href?: string;
  badge?: number;
}

/** The global block: what is shared by every faculty. */
export function GlobalAdminLinks({ pendingReceipts }: { pendingReceipts: number }) {
  const links: GlobalLink[] = [
    { icon: Building2, label: "Facultés", description: "Liste des facultés et niveaux", href: `${ADMIN_ROOT}/faculties` },
    { icon: CreditCard, label: "Paiements", description: "Reçus de toutes les facultés", href: `${ADMIN_ROOT}/payments`, badge: pendingReceipts },
    { icon: Layers, label: "Niveaux", description: "1A … 6A, Résidanat", href: `${ADMIN_ROOT}/faculties?tab=levels` },
    { icon: Users, label: "Utilisateurs", description: "Comptes, abonnements et rôles", href: `${ADMIN_ROOT}/users` },
    { icon: ScrollText, label: "Journal d'audit", description: "Qui a changé quoi", href: `${ADMIN_ROOT}/audit` },
  ];
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {links.map((link) => (
        <li key={link.label}>
          <GlobalLinkCard link={link} />
        </li>
      ))}
    </ul>
  );
}

function GlobalLinkCard({ link }: { link: GlobalLink }) {
  const { icon: Icon } = link;
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-semibold">
          {link.label}
          {link.badge !== undefined && link.badge > 0 && (
            <Badge className="bg-danger text-danger-foreground tabular-nums">
              {link.badge}
              <span className="sr-only"> en attente</span>
            </Badge>
          )}
        </span>
        <span className="block text-sm text-muted-foreground">{link.description}</span>
      </span>
    </>
  );
  if (!link.href) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed bg-card/50 p-4 text-muted-foreground" aria-disabled="true">
        {body}
        <SoonBadge />
      </div>
    );
  }
  return (
    <Link
      href={link.href}
      className="flex items-center gap-3 rounded-2xl border bg-card p-4 outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
    >
      {body}
      <LinkPendingIcon className="size-4">
        <ArrowRight className="size-4 text-muted-foreground" aria-hidden="true" />
      </LinkPendingIcon>
    </Link>
  );
}
