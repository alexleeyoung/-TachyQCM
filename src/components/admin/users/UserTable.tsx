"use client";

import Link from "next/link";
import { CalendarRange, CircleCheck, CircleDashed } from "lucide-react";

import { DataTable, type Column } from "@/components/admin/kit/DataTable";
import { Pagination } from "@/components/admin/kit/Pagination";
import { RelativeTime } from "@/components/admin/kit/RelativeTime";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { TableToolbar } from "@/components/admin/kit/TableToolbar";
import { useTableParams } from "@/components/admin/kit/use-table-params";
import { UserAvatar } from "@/components/admin/users/UserAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  INACTIVE_DAYS,
  ROLE_LABELS,
  USER_DATE_KEYS,
  USER_ROLES,
  USER_SORTS,
  USER_SORT_LABELS,
  USER_STATUSES,
  USER_STATUS_BADGE,
  USER_STATUS_LABELS,
  USER_TABLE,
  trialChipTitle,
  userPath,
} from "@/lib/admin/users";
import type { Role } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import type { UserListResult, UserListRow } from "@/types/admin-users";

interface UserTableProps {
  result: UserListResult;
  size: number;
  filtered: boolean;
  now: number;
}

const ROLE_TONE: Record<Role, string> = {
  ADMIN: "border-primary/30 bg-primary/10 text-primary",
  SUB_ADMIN: "border-teal-500/30 bg-teal-500/10 text-teal-700 dark:text-teal-300",
  USER: "",
};

export function RoleBadge({ role }: { role: Role }) {
  return (
    <Badge variant="outline" className={cn("font-normal", ROLE_TONE[role])}>
      {ROLE_LABELS[role]}
    </Badge>
  );
}

/** "3A · Oran" chips of the running subscriptions, with the faculty's color ("· essai" for a trial). */
export function YearChips({ years, now, limit = 3 }: { years: UserListRow["years"]; now: number; limit?: number }) {
  if (years.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {years.slice(0, limit).map((y) => {
        const chip = (
          <span
            data-faculty-color={y.facultyColor}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs whitespace-nowrap",
              y.trialEndsAt && "border-dashed text-muted-foreground",
            )}
          >
            <span className="size-1.5 rounded-full bg-faculty" aria-hidden="true" />
            {y.label}
          </span>
        );
        if (!y.trialEndsAt) return <span key={y.label}>{chip}</span>;
        const title = trialChipTitle(new Date(y.trialEndsAt), new Date(now));
        return (
          <Tooltip key={y.label}>
            {/* Inside a clickable row: the chip itself is focusable so the time left can be read */}
            <TooltipTrigger asChild>
              <span tabIndex={0} className="relative z-10 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                {chip}
                <span className="sr-only">, {title}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>{title}</TooltipContent>
          </Tooltip>
        );
      })}
      {years.length > limit && <span className="text-xs text-muted-foreground">+{years.length - limit}</span>}
    </span>
  );
}

/** Users of every faculty: search, filters, sort, all in the URL; each row opens the user page. */
export function UserTable({ result, size, filtered, now }: UserTableProps) {
  const columns: Column<UserListRow>[] = [
    {
      key: "user",
      header: "Utilisateur",
      cell: (u) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar user={u} />
          <div className="grid min-w-0 max-w-64">
            <Link href={userPath(u.id)} className="truncate font-medium outline-none after:absolute after:inset-0 hover:text-primary focus-visible:underline">
              {u.name ?? u.email}
            </Link>
            {u.name && <span className="truncate text-xs text-muted-foreground">{u.email}</span>}
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Rôle",
      cell: (u) => (
        <span className="grid gap-1">
          <RoleBadge role={u.role} />
          {u.role === "SUB_ADMIN" && u.staffFaculties.length > 0 && (
            <span className="truncate text-xs text-muted-foreground">{u.staffFaculties.join(", ")}</span>
          )}
        </span>
      ),
    },
    { key: "years", header: "Années actives", cell: (u) => <YearChips years={u.years} now={now} /> },
    { key: "status", header: "Statut", cell: (u) => <StatusBadge status={USER_STATUS_BADGE[u.status]} /> },
    {
      key: "verified",
      header: "Email",
      cell: (u) =>
        u.emailVerified ? (
          <span className="inline-flex items-center gap-1 text-xs text-success">
            <CircleCheck className="size-3.5" aria-hidden="true" /> Vérifié
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <CircleDashed className="size-3.5" aria-hidden="true" /> Non vérifié
          </span>
        ),
    },
    {
      key: "activity",
      header: "Dernière activité",
      cell: (u) => (
        <span className="flex items-center gap-1.5">
          {u.connected && (
            <span className="size-2 shrink-0 rounded-full bg-success" title="Connecté sur un appareil">
              <span className="sr-only">Connecté</span>
            </span>
          )}
          {u.lastActivityAt ? <RelativeTime iso={u.lastActivityAt} now={now} /> : <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    { key: "created", header: "Inscrit", cell: (u) => <RelativeTime iso={u.createdAt} now={now} /> },
  ];

  return (
    <div className="grid gap-4">
      <TableToolbar
        searchLabel="Rechercher un utilisateur"
        searchPlaceholder="Nom ou email…"
        stacked
        filters={[
          { key: "role", label: "Rôle", options: USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })) },
          { key: "faculty", label: "Faculté", options: result.faculties.map((f) => ({ value: f.id, label: f.label })) },
          { key: "level", label: "Niveau actif", options: result.levels.map((l) => ({ value: l.id, label: l.label })) },
          { key: "status", label: "Statut", options: USER_STATUSES.map((s) => ({ value: s, label: USER_STATUS_LABELS[s] })) },
          {
            key: "verified",
            label: "Email",
            options: [
              { value: "yes", label: "Vérifié" },
              { value: "no", label: "Non vérifié" },
            ],
          },
          { key: "activity", label: "Activité", options: [{ value: "inactive", label: `Inactif depuis ${INACTIVE_DAYS} jours` }] },
        ]}
        sorts={USER_SORTS.map((s) => ({ value: s, label: USER_SORT_LABELS[s] }))}
        defaultSort={USER_TABLE.defaultSort}
        extraKeys={[...USER_DATE_KEYS]}
      >
        <CreatedDates />
      </TableToolbar>

      <DataTable
        label="Utilisateurs"
        columns={columns}
        rows={result.rows}
        getRowId={(u) => u.id}
        rowClassName={() => "relative cursor-pointer"}
        empty={
          filtered
            ? { title: "Aucun utilisateur ne correspond", description: "Change la recherche ou les filtres." }
            : { title: "Aucun utilisateur pour l'instant" }
        }
        mobileCard={(u) => ({
          leading: <UserAvatar user={u} />,
          title: (
            <Link href={userPath(u.id)} className="flex w-full items-center gap-2 after:absolute after:inset-0">
              <span className="truncate">{u.name ?? u.email}</span>
              {u.role !== "USER" && <RoleBadge role={u.role} />}
            </Link>
          ),
          meta: [
            u.years.length > 0 ? u.years.map((y) => y.label).join(", ") : USER_STATUS_LABELS[u.status],
            <>
              {u.connected ? "Connecté · " : ""}
              {u.lastActivityAt ? (
                <>
                  Actif <RelativeTime iso={u.lastActivityAt} now={now} />
                </>
              ) : (
                <>
                  Inscrit <RelativeTime iso={u.createdAt} now={now} />
                </>
              )}
            </>,
          ],
        })}
      />

      {result.total > 0 && <Pagination total={result.total} window={result.window} size={size} />}
    </div>
  );
}

/** Account creation range (Algiers days, both ends included). */
function CreatedDates() {
  const { searchParams, setParams } = useTableParams();
  const count = USER_DATE_KEYS.filter((k) => searchParams.get(k)).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="h-9 rounded-lg bg-card">
          <CalendarRange aria-hidden="true" /> Inscription
          {count > 0 && (
            <Badge variant="secondary" className="ml-0.5 h-5 min-w-5 px-1 tabular-nums">
              {count}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-72 gap-3">
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Inscrit</legend>
          <div className="grid grid-cols-2 gap-2">
            {USER_DATE_KEYS.map((key) => (
              <div key={key} className="grid gap-1">
                <Label htmlFor={`user-${key}`} className="text-xs font-normal text-muted-foreground">
                  {key === "from" ? "Du" : "Au"}
                </Label>
                <Input
                  id={`user-${key}`}
                  type="date"
                  className="h-8 px-2 text-sm"
                  value={searchParams.get(key) ?? ""}
                  onChange={(e) => setParams({ [key]: e.target.value || null })}
                />
              </div>
            ))}
          </div>
        </fieldset>
        {count > 0 && (
          <Button variant="link" size="sm" className="h-auto justify-self-start px-0" onClick={() => setParams({ from: null, to: null })}>
            Effacer les dates
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
