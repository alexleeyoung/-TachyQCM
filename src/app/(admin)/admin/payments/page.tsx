import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { ProofReviewCard } from "@/components/admin/payments/ProofReviewCard";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import { first, type Params } from "@/lib/sessions/url";
import { cn } from "@/lib/utils";
import { requirePermission } from "@/server/auth";
import { countPendingProofsByFaculty, listPendingProofs } from "@/server/payment-proofs";

export const metadata: Metadata = { title: "Reçus de paiement" };

const PAYMENTS_PATH = `${ADMIN_ROOT}/payments`;

export default function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  return (
    <AdminPage
      breadcrumb={[{ label: "Toutes les facultés", href: ADMIN_ROOT }, { label: "Paiements" }]}
      title="Reçus de paiement"
      summary="Reçus CCP / BaridiMob en attente, du plus ancien au plus récent."
    >
      <Suspense fallback={<QueueSkeleton />}>
        <PendingQueue searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function PendingQueue({ searchParams }: { searchParams: Promise<Params> }) {
  // Receipts are money: admins only (sub admins are sent to their workspace)
  // Permission first: it marks the render as per-request before any query
  const [, params] = await Promise.all([requirePermission("payments.review"), searchParams]);
  const faculties = await countPendingProofsByFaculty();
  const requested = first(params.faculty);
  const selected = faculties.find((f) => f.slug === requested) ?? null;
  const proofs = await listPendingProofs(selected?.slug);
  const total = faculties.reduce((sum, f) => sum + f.count, 0);

  return (
    <>
      {faculties.length > 1 && (
        <nav aria-label="Filtrer par faculté" className="flex gap-2 overflow-x-auto pb-1">
          <FilterChip href={PAYMENTS_PATH} active={!selected} label="Toutes" count={total} />
          {faculties.map((f) => (
            <FilterChip key={f.slug} href={`${PAYMENTS_PATH}?faculty=${f.slug}`} active={selected?.slug === f.slug} label={f.name} count={f.count} />
          ))}
        </nav>
      )}
      {proofs.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            {selected ? `Aucun reçu en attente à ${selected.name}. 🎉` : "Aucun reçu en attente. 🎉"}
          </CardContent>
        </Card>
      ) : (
        <>
          <p className="text-sm font-medium">{proofs.length === 1 ? "1 reçu en attente" : `${proofs.length} reçus en attente`}</p>
          <ul className="grid gap-4">
            {proofs.map((proof) => (
              <li key={proof.id}>
                <ProofReviewCard proof={proof} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function FilterChip({ href, active, label, count }: { href: string; active: boolean; label: string; count: number }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent",
      )}
    >
      {label}
      <span className={cn("tabular-nums", count > 0 && !active ? "font-semibold text-wrong" : "opacity-80")}>{count}</span>
    </Link>
  );
}

function QueueSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true">
      <span className="sr-only">Chargement des reçus…</span>
      {[0, 1].map((i) => (
        <Skeleton key={i} className="h-48 w-full rounded-2xl" />
      ))}
    </div>
  );
}
