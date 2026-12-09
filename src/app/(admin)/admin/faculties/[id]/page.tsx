import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Suspense } from "react";

import { FacultyIdentityCard } from "@/components/admin/faculties/FacultyIdentityCard";
import { EntityHistory } from "@/components/admin/audit/EntityHistory";
import { FacultyInterestsCard } from "@/components/admin/faculties/FacultyInterestsCard";
import { FacultyStaffCard } from "@/components/admin/faculties/FacultyStaffCard";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { StatusBadge } from "@/components/admin/kit/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { notifyBlockReason } from "@/lib/admin/faculties";
import { ADMIN_FACULTIES_PATH, ADMIN_ROOT, adminFacultyPath } from "@/lib/faculty/paths";
import { currentPrice } from "@/lib/faculty/price";
import { formatPrice, plural } from "@/lib/format";
import { isPublicStorageConfigured } from "@/lib/r2";
import { first, type Params } from "@/lib/sessions/url";
import { getFacultyAdminRow, getFacultyInterests, listFacultyStaff, listFacultyYearsAdmin } from "@/server/admin/faculties";
import { requirePermission } from "@/server/auth";
import { facultyOpenEmail } from "@/server/email";
import type { AdminFacultyRow, AdminFacultyYearRow } from "@/types/admin-faculties";

export const metadata: Metadata = { title: "Faculté" };

/** A faculty's admin page (decision A6: by id, the slug can change while it is empty). */
export default function FacultyAdminPage({ params, searchParams }: PageProps<"/admin/faculties/[id]">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="la faculté" rows={5} />}>
      <FacultyContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function FacultyContent({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const [, { id }, query] = await Promise.all([requirePermission("faculties.manage"), params, searchParams]);
  const data = await loadFaculty(id);
  if (!data) notFound();
  const { faculty, years, interests, staff, now } = data;
  const email = facultyOpenEmail(faculty.name, faculty.slug);

  return (
    <AdminPage
      breadcrumb={[{ label: "Toutes les facultés", href: ADMIN_ROOT }, { label: "Facultés", href: ADMIN_FACULTIES_PATH }, { label: faculty.name }]}
      title={faculty.name}
      summary={faculty.fullName}
      actions={
        <Button asChild variant="outline">
          <Link href={adminFacultyPath(faculty.slug)}>
            Gérer le contenu <ArrowRight />
          </Link>
        </Button>
      }
    >
      <FacultyIdentityCard faculty={faculty} emblemUploads={isPublicStorageConfigured()} openEdit={first(query.edit) === "1"} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <YearsSummary faculty={faculty} rows={years} now={now} />
        <FacultyInterestsCard
          facultyId={faculty.id}
          interests={interests}
          blockReason={notifyBlockReason({ isActive: faculty.isActive, openYears: faculty.openYears, pending: interests.pending })}
          email={{ subject: email.subject, text: email.text, url: email.url }}
          now={now}
        />
        <FacultyStaffCard facultyId={faculty.id} facultySlug={faculty.slug} facultyName={faculty.name} staff={staff} />
        <EntityHistory types={["faculty"]} entityId={faculty.id} />
      </div>
    </AdminPage>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadFaculty(id: string) {
  const now = Date.now();
  const faculty = await getFacultyAdminRow(id, new Date(now));
  if (!faculty) return null;
  const [years, interests, staff] = await Promise.all([
    listFacultyYearsAdmin(faculty.id, new Date(now)),
    getFacultyInterests(faculty.id),
    listFacultyStaff(faculty.id),
  ]);
  return { faculty, years, interests, staff, now };
}

function YearsSummary({ faculty, rows, now }: { faculty: AdminFacultyRow; rows: AdminFacultyYearRow[]; now: number }) {
  const opened = rows.filter((r) => r.year !== null);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Années</CardTitle>
        <CardDescription>
          {opened.length === 0 ? "Aucune année ouverte." : `${plural(opened.length, "année")} ouverte${opened.length > 1 ? "s" : ""} · ${plural(faculty.activeSubscribers, "abonné")} actif${faculty.activeSubscribers > 1 ? "s" : ""}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {opened.length > 0 && (
          <ul className="divide-y rounded-xl border text-sm">
            {opened.map(({ level, year }) => {
              const price = currentPrice({ ...year!, promoEndsAt: year!.promoEndsAt ? new Date(year!.promoEndsAt) : null }, new Date(now));
              return (
                <li key={level.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="flex items-center gap-2 font-medium">
                    {level.name} <StatusBadge status={year!.isActive ? "yearActive" : "yearHidden"} />
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {formatPrice(price.price)}
                    {price.price < price.regularPrice && " (lancement)"} · {plural(year!.activeSubscribers, "abonné")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <Button asChild variant="outline" className="justify-self-start">
          <Link href={adminFacultyPath(faculty.slug, "/structure")}>
            {opened.length === 0 ? "Ouvrir des années" : "Onglet Années"} <ArrowRight />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
