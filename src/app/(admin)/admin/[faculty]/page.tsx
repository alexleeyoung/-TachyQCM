import { Suspense } from "react";
import type { Metadata } from "next";
import { CreditCard, FilePenLine, FilePlus2, FileStack, Flag, KeyRound, MessageSquarePlus, MessagesSquare } from "lucide-react";

import Link from "next/link";

import { BusinessStatsBlock } from "@/components/admin/stats/BusinessStatsBlock";
import { ContentHealthTable } from "@/components/admin/stats/ContentHealthTable";
import { PeriodSwitch } from "@/components/admin/stats/PeriodSwitch";
import { StatsSkeleton, TableCardSkeleton } from "@/components/admin/stats/StatsSkeleton";
import { CountCard, SoonShortcut, WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { Button } from "@/components/ui/button";
import { codesPath } from "@/lib/admin/codes";
import { commentsPath } from "@/lib/comments/moderation";
import { reportsPath } from "@/lib/admin/reports";
import { statRangeFromParams } from "@/lib/admin/stats";
import { teamPath } from "@/lib/admin/team";
import { ADMIN_ROOT, adminFacultyPath } from "@/lib/faculty/paths";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission, requireStaffUser } from "@/server/auth";
import { getBusinessStats, getContentHealth } from "@/server/admin/stats";
import { getAdminHomeData } from "@/server/staff";
import type { StatRange } from "@/types/admin-stats";

// The layout's title template only reaches child segments, not this page: the faculty is added here
export async function generateMetadata({ params }: PageProps<"/admin/[faculty]">): Promise<Metadata> {
  const faculty = await resolveAdminFaculty((await params).faculty);
  return { title: `Accueil · ${faculty.name}` };
}

export default function AdminFacultyHomePage({ params, searchParams }: PageProps<"/admin/[faculty]">) {
  return (
    <Suspense fallback={<WorkHomeSkeleton />}>
      <AdminFacultyHome params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Today's admin home, scoped to the faculty of the URL, then its numbers and content health. */
async function AdminFacultyHome({ params, searchParams }: PageProps<"/admin/[faculty]">) {
  const [session, faculty, query] = await Promise.all([
    requirePermission("admin.access"),
    params.then((p) => resolveAdminFaculty(p.faculty)),
    searchParams,
  ]);
  const range = statRangeFromParams(query.range);
  const [user, data] = await Promise.all([requireStaffUser(session.id), getAdminHomeData(faculty.id)]);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <WorkHomeHeader eyebrow={`Mode admin · ${faculty.name}`} firstName={user.firstName} subtitle="Voici ce qui t'attend aujourd'hui dans cette faculté." />

      <WorkSection title="À traiter">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <CountCard
            icon={CreditCard}
            tone="bg-qcm/10 text-qcm"
            count={data.receipts}
            label={data.receipts === 1 ? "reçu en attente" : "reçus en attente"}
            emptyText="Aucun reçu en attente"
            action={{ href: `${ADMIN_ROOT}/payments?faculty=${faculty.slug}`, label: "Voir les reçus" }}
          />
          <CountCard
            icon={Flag}
            tone="bg-wrong/10 text-wrong"
            count={data.reports}
            label={data.reports === 1 ? "signalement ouvert" : "signalements ouverts"}
            emptyText="Aucun signalement ouvert"
            action={{ href: reportsPath(faculty.slug), label: "Voir les signalements" }}
          />
          <CountCard
            icon={FilePenLine}
            tone="bg-qroc/10 text-qroc"
            count={data.drafts}
            label={data.drafts === 1 ? "brouillon à relire" : "brouillons à relire"}
            emptyText="Aucun brouillon à relire"
            action={{ href: adminFacultyPath(faculty.slug, "/questions?tab=review"), label: "Relire" }}
          />
          <CountCard
            icon={MessageSquarePlus}
            tone="bg-primary/10 text-primary"
            count={data.requests}
            label={data.requests === 1 ? "demande de l'équipe" : "demandes de l'équipe"}
            emptyText="Aucune demande de l'équipe"
            action={{ href: teamPath(faculty.slug, "requests"), label: "Voir les demandes" }}
          />
          <CountCard
            icon={MessagesSquare}
            tone="bg-cas-clinique/10 text-cas-clinique"
            count={data.comments}
            label={data.comments === 1 ? "commentaire signalé" : "commentaires signalés"}
            emptyText="Aucun commentaire signalé"
            action={{ href: commentsPath(faculty.slug), label: "Voir les commentaires" }}
          />
        </div>
      </WorkSection>

      <WorkSection title={`Chiffres · ${faculty.name}`} action={<PeriodSwitch range={range} basePath={adminFacultyPath(faculty.slug)} />}>
        <Suspense key={range} fallback={<StatsSkeleton />}>
          <FacultyStats facultyId={faculty.id} range={range} />
        </Suspense>
      </WorkSection>

      <WorkSection title="Santé du contenu">
        <Suspense fallback={<TableCardSkeleton label="la santé du contenu" />}>
          <FacultyContentHealth facultyId={faculty.id} slug={faculty.slug} />
        </Suspense>
      </WorkSection>

      <WorkSection title="Raccourcis">
        <div className="flex flex-wrap gap-2">
          <SoonShortcut icon={FileStack} label="Nouvel examen" />
          <SoonShortcut icon={FilePlus2} label="Nouvelle question" />
          <Button asChild variant="outline" className="h-10 rounded-xl">
            <Link href={`${codesPath(faculty.slug)}?new=1`}>
              <KeyRound aria-hidden="true" /> Générer des codes
            </Link>
          </Button>
        </div>
      </WorkSection>
    </div>
  );
}

/** This faculty's numbers, cached a few minutes per range. */
async function FacultyStats({ facultyId, range }: { facultyId: string; range: StatRange }) {
  return <BusinessStatsBlock stats={await getBusinessStats(range, facultyId)} scope="faculty" />;
}

async function FacultyContentHealth({ facultyId, slug }: { facultyId: string; slug: string }) {
  return <ContentHealthTable slug={slug} rows={await getContentHealth(facultyId)} />;
}
