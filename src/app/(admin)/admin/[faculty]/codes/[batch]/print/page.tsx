import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";

import { PrintButton } from "@/components/admin/codes/PrintButton";
import { PrintableCodes } from "@/components/admin/codes/PrintableCodes";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CARDS_PER_PAGE, NO_LABEL_NAME, batchPath, displayHost, labelFromSegment } from "@/lib/admin/codes";
import { plural } from "@/lib/format";
import { siteBase } from "@/lib/site";
import { getBatch } from "@/server/admin/codes";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { requirePermission } from "@/server/auth";

export const metadata: Metadata = { title: "Imprimer les codes" };

type BatchParams = Promise<{ faculty: string; batch: string }>;

export default function PrintCodesPage({ params }: PageProps<"/admin/[faculty]/codes/[batch]/print">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto h-[60vh] w-full max-w-3xl rounded-2xl" />}>
      <PrintFrame params={params} />
    </Suspense>
  );
}

async function loadPrint(params: BatchParams) {
  const [, { faculty: slug, batch: segment }] = await Promise.all([requirePermission("codes.generate"), params]);
  const faculty = await resolveAdminFaculty(slug);
  const batch = await getBatch(faculty.id, labelFromSegment(segment), new Date());
  if (!batch) notFound();
  return { faculty, batch };
}

/** The batch's codes that can still be redeemed, as A4 pages of 10 cards. */
async function PrintFrame({ params }: { params: BatchParams }) {
  const { faculty, batch } = await loadPrint(params);
  const cards = batch.codes.filter((c) => c.status === "available").map((c) => ({ code: c.code, yearName: c.yearName, validUntil: c.validUntil }));
  const pages = Math.ceil(cards.length / CARDS_PER_PAGE);
  const back = batchPath(faculty.slug, batch.label);

  return (
    <div className="grid gap-6">
      <div data-print-hide className="mx-auto flex w-full max-w-[210mm] flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href={back}>
              <ArrowLeft /> {batch.label ?? NO_LABEL_NAME}
            </Link>
          </Button>
          <h1 className="text-xl font-bold tracking-tight">Imprimer les cartes</h1>
          <p className="text-sm text-muted-foreground">
            {cards.length === 0
              ? "Aucun code disponible à imprimer dans ce lot."
              : `${plural(cards.length, "code")} ${cards.length > 1 ? "disponibles" : "disponible"} ·${plural(pages, "page")} A4 de ${CARDS_PER_PAGE} cartes. Les codes utilisés, expirés et révoqués ne sont pas imprimés.`}
          </p>
        </div>
        {cards.length > 0 && <PrintButton />}
      </div>
      {cards.length > 0 && <PrintableCodes faculty={faculty} cards={cards} host={displayHost(siteBase(), faculty.slug)} />}
    </div>
  );
}
