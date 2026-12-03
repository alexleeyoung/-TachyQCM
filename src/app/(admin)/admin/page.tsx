import { Suspense } from "react";
import type { Metadata } from "next";
import { CreditCard, FilePenLine, FilePlus2, FileStack, Flag, KeyRound } from "lucide-react";

import { CountCard, SoonShortcut, WorkHomeHeader, WorkSection } from "@/components/work/WorkHome";
import { WorkHomeSkeleton } from "@/components/work/WorkSkeletons";
import { requirePermission } from "@/server/auth";
import { getAdminHomeData, getStaffUser } from "@/server/staff";

export const metadata: Metadata = { title: "Accueil" };

export default function AdminHomePage() {
  return (
    <Suspense fallback={<WorkHomeSkeleton />}>
      <AdminHome />
    </Suspense>
  );
}

async function AdminHome() {
  const session = await requirePermission("admin.access");
  const [user, data] = await Promise.all([getStaffUser(session.id), getAdminHomeData(session.id)]);

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8">
      <WorkHomeHeader eyebrow="Mode admin" firstName={user.firstName} subtitle="Voici ce qui t'attend aujourd'hui." />

      <WorkSection title="À traiter">
        <div className="grid gap-4 sm:grid-cols-3">
          <CountCard
            icon={CreditCard}
            tone="bg-qcm/10 text-qcm"
            count={data.receipts}
            label={data.receipts === 1 ? "reçu en attente" : "reçus en attente"}
            emptyText="Aucun reçu en attente"
            action={{ href: "/admin/payments", label: "Voir les reçus" }}
          />
          <CountCard
            icon={Flag}
            tone="bg-wrong/10 text-wrong"
            count={data.reports}
            label={data.reports === 1 ? "signalement ouvert" : "signalements ouverts"}
            emptyText="Aucun signalement ouvert"
            action="soon"
          />
          <CountCard
            icon={FilePenLine}
            tone="bg-qroc/10 text-qroc"
            count={data.drafts}
            label={data.drafts === 1 ? "brouillon à relire" : "brouillons à relire"}
            emptyText="Aucun brouillon à relire"
            action="soon"
          />
        </div>
      </WorkSection>

      <WorkSection title="Raccourcis">
        <div className="flex flex-wrap gap-2">
          <SoonShortcut icon={FileStack} label="Nouvel examen" />
          <SoonShortcut icon={FilePlus2} label="Nouvelle question" />
          <SoonShortcut icon={KeyRound} label="Générer des codes" />
        </div>
      </WorkSection>
    </div>
  );
}
