import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BatchActions } from "@/components/admin/codes/BatchActions";
import { EntityHistory } from "@/components/admin/audit/EntityHistory";
import { BatchCodesTable } from "@/components/admin/codes/BatchCodesTable";
import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { NO_LABEL_NAME, NO_LABEL_SEGMENT, algiersDay, codesPath, defaultDeadlineDay, labelFromSegment, lastDayText, maxDeadlineDay } from "@/lib/admin/codes";
import { adminFacultyPath } from "@/lib/faculty/paths";
import { formatShortDate, plural } from "@/lib/format";
import { getBatch } from "@/server/admin/codes";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Lot de codes" };

type BatchParams = Promise<{ faculty: string; batch: string }>;

export default function BatchPage({ params }: PageProps<"/admin/[faculty]/codes/[batch]">) {
  return (
    <Suspense fallback={<DataTableSkeleton label="les codes du lot" rows={10} />}>
      <BatchFrame params={params} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadBatch(params: BatchParams) {
  const [, { faculty: slug, batch: segment }] = await Promise.all([requirePermission("codes.generate"), params]);
  const faculty = await resolveAdminFaculty(slug);
  const now = new Date();
  const batch = await getBatch(faculty.id, labelFromSegment(segment), now);
  if (!batch) notFound();
  return { faculty, batch, now };
}

async function BatchFrame({ params }: { params: BatchParams }) {
  const { faculty, batch, now } = await loadBatch(params);
  const { counts } = batch;
  const name = batch.label ?? NO_LABEL_NAME;

  return (
    <AdminPage
      breadcrumb={[
        { label: faculty.name, href: adminFacultyPath(faculty.slug) },
        { label: "Codes", href: codesPath(faculty.slug) },
        { label: name },
      ]}
      title={name}
      summary={[
        batch.yearLabels.join(", "),
        plural(batch.codes.length, "code"),
        `${counts.used} ${counts.used > 1 ? "utilisés" : "utilisé"}`,
        `${counts.available} ${counts.available > 1 ? "disponibles" : "disponible"}`,
        `valable jusqu'au ${lastDayText(batch.validUntil)}`,
        `créé le ${formatShortDate(batch.createdAt)}${batch.creator ? ` par ${batch.creator}` : ""}`,
      ].join(" · ")}
      actions={
        <BatchActions
          label={batch.label}
          available={counts.available}
          unused={counts.available + counts.expired + counts.revoked}
          defaultDay={defaultDeadlineDay(now)}
          minDay={algiersDay(now)}
          maxDay={maxDeadlineDay(now)}
        />
      }
    >
      <BatchCodesTable codes={batch.codes} counts={counts} showYear={batch.yearLabels.length > 1} now={now.getTime()} />
      <EntityHistory types={["approval_code_batch"]} entityId={batch.label ?? NO_LABEL_SEGMENT} facultyId={faculty.id} />
    </AdminPage>
  );
}
