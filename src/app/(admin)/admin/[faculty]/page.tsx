import { Suspense } from "react";
import type { Metadata } from "next";
import { CreditCard, FilePenLine, FilePlus2, FileStack, Flag, KeyRound } from "lucide-react";

import Link from "next/link";

import { CountCard, SoonShortcut, WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { Button } from "@/components/ui/button";
import { codesPath } from "@/lib/admin/codes";
import { reportsPath } from "@/lib/admin/reports";
import { ADMIN_ROOT, adminFacultyPath } from "@/lib/faculty/paths";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";
import { getAdminHomeData, getStaffUser } from "@/server/staff";

// The layout's title template only reaches child segments, not this page: the faculty is added here
export async function generateMetadata({ params }: PageProps<"/admin/[faculty]">): Promise<Metadata> {
  const faculty = await resolveAdminFaculty((await params).faculty);
  return { title: `Accueil · ${faculty.name}` };
}

export default function AdminFacultyHomePage({ params }: PageProps<"/admin/[faculty]">) {
  return (
    <Suspense fallback={<WorkHomeSkeleton />}>
      <AdminFacultyHome params={params} />
    </Suspense>
  );
}

/** Today's admin home, scoped to the faculty of the URL. */
async function AdminFacultyHome({ params }: { params: Promise<{ faculty: string }> }) {
  const [session, faculty] = await Promise.all([requirePermission("admin.access"), params.then((p) => resolveAdminFaculty(p.faculty))]);
  const [user, data] = await Promise.all([getStaffUser(session.id), getAdminHomeData(faculty.id)]);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <WorkHomeHeader eyebrow={`Mode admin · ${faculty.name}`} firstName={user.firstName} subtitle="Voici ce qui t'attend aujourd'hui dans cette faculté." />

      <WorkSection title="À traiter">
        <div className="grid gap-4 sm:grid-cols-3">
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
        </div>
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
