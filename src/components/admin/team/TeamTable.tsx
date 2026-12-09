"use client";

import Link from "next/link";
import { ClipboardList } from "lucide-react";

import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { RowMenu } from "@/components/admin/kit/RowControls";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { acceptedRate, authorBankPath } from "@/lib/admin/team";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TeamMemberStats } from "@/types/admin-team";

interface TeamTableProps {
  faculty: string;
  members: TeamMemberStats[];
  now: number;
}

function Num({ n, tone }: { n: number; tone?: string }) {
  return <span className={cn(n === 0 ? "text-muted-foreground/60" : tone)}>{n}</span>;
}

function Rate({ member }: { member: TeamMemberStats }) {
  const rate = acceptedRate(member.accepted, member.reviewed);
  if (rate === null) return <span className="text-muted-foreground/60" title="Aucune question relue pour l'instant">–</span>;
  return (
    <span
      className={cn(rate >= 80 ? "text-correct" : rate >= 50 ? "text-amber-700 dark:text-amber-400" : "text-wrong")}
      title={`${member.accepted} publiées sans renvoi sur ${member.reviewed} relues`}
    >
      {rate} %
    </span>
  );
}

/** T4: one row per sub admin of the faculty; the name opens the question bank filtered on them. */
export function TeamTable({ faculty, members, now }: TeamTableProps) {
  const name = (m: TeamMemberStats) => (
    <Link href={authorBankPath(faculty, m.id)} className="font-medium hover:text-primary hover:underline">
      {m.name}
    </Link>
  );

  const columns: Column<TeamMemberStats>[] = [
    {
      key: "name",
      header: "Sous-admin",
      cell: (m) => (
        <span className="grid">
          {name(m)}
          <span className="truncate text-xs text-muted-foreground">{m.email}</span>
        </span>
      ),
    },
    { key: "assigned", header: "À saisir", numeric: true, cell: (m) => <Num n={m.assignedOpen} tone="font-medium text-primary" /> },
    { key: "week", header: "Cette semaine", numeric: true, cell: (m) => <Num n={m.thisWeek} tone="font-semibold" /> },
    { key: "month", header: "Ce mois", numeric: true, cell: (m) => <Num n={m.thisMonth} /> },
    { key: "drafts", header: "Brouillons", numeric: true, cell: (m) => <Num n={m.drafts} tone="text-amber-700 dark:text-amber-400" /> },
    { key: "sentBack", header: "Renvoyées", numeric: true, cell: (m) => <Num n={m.sentBack} tone="text-wrong" /> },
    { key: "published", header: "Publiées", numeric: true, cell: (m) => <Num n={m.published} tone="text-correct" /> },
    { key: "rate", header: "Taux accepté", numeric: true, cell: (m) => <Rate member={m} /> },
    { key: "reports", header: "Signal. ouverts", numeric: true, cell: (m) => <Num n={m.openReports} tone="font-medium text-wrong" /> },
    {
      key: "activity",
      header: "Dernière activité",
      className: "text-xs text-muted-foreground",
      cell: (m) => (m.lastActivity ? <RelativeTime iso={m.lastActivity} now={now} /> : "Jamais"),
    },
  ];

  return (
    <DataTable
      label="Équipe"
      columns={columns}
      rows={members}
      getRowId={(m) => m.id}
      empty={{
        title: "Aucun sous-admin",
        description: "Ajoute des sous-admins à cette faculté depuis sa page (carte « Équipe »).",
      }}
      mobileCard={(m) => {
        const rate = acceptedRate(m.accepted, m.reviewed);
        return {
          title: name(m),
          meta: [
            `${plural(m.thisWeek, "question")} cette semaine · ${m.thisMonth} ce mois`,
            `${plural(m.drafts, "brouillon")} · ${m.sentBack} renvoyée${m.sentBack > 1 ? "s" : ""} · ${m.published} publiée${m.published > 1 ? "s" : ""}`,
            `Taux accepté ${rate === null ? "–" : `${rate} %`} · ${plural(m.openReports, "signalement")} · ${m.assignedOpen} à saisir`,
          ],
        };
      }}
      rowActions={(m) => (
        <RowMenu name={m.name}>
          <DropdownMenuItem asChild>
            <Link href={authorBankPath(faculty, m.id)}>
              <ClipboardList /> Voir ses questions
            </Link>
          </DropdownMenuItem>
        </RowMenu>
      )}
    />
  );
}
