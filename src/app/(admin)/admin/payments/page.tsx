import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AdminPage } from "@/components/admin/kit/AdminPage";
import { DataTableSkeleton } from "@/components/admin/kit/DataTable";
import { UrlTabs } from "@/components/admin/kit/UrlTabs";
import { ProofHistoryTable } from "@/components/admin/payments/ProofHistoryTable";
import { ProofQueue } from "@/components/admin/payments/ProofQueue";
import { RevenueStrip } from "@/components/admin/payments/RevenueStrip";
import { Skeleton } from "@/components/ui/skeleton";
import { PAYMENT_TABS, algiersMonth, historyStateFromParams, parseMonth, paymentTabOf, type PaymentTab } from "@/lib/admin/payments";
import { isTableFiltered } from "@/lib/admin/table-url";
import { ADMIN_ROOT } from "@/lib/faculty/paths";
import { formatPrice } from "@/lib/format";
import { first, type Params } from "@/lib/sessions/url";
import { cn } from "@/lib/utils";
import { requirePermission } from "@/server/auth";
import { getRevenueSummary, listPaymentFaculties, listPendingProofs, listProofHistory } from "@/server/payment-proofs";
import type { PaymentFaculty } from "@/types/admin-payments";

export const metadata: Metadata = { title: "Paiements" };

const PAYMENTS_PATH = `${ADMIN_ROOT}/payments`;

export default function AdminPaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  return (
    <Suspense fallback={<PaymentsSkeleton />}>
      <PaymentsFrame searchParams={searchParams} />
    </Suspense>
  );
}

/** Outside the component: the request time is read once, not during render. */
async function loadPayments(searchParams: Promise<Params>) {
  // Receipts are money: admins only. Permission first: it marks the render as per-request
  const [, params] = await Promise.all([requirePermission("payments.review"), searchParams]);
  const faculties = await listPaymentFaculties();
  const now = new Date();
  const selected = faculties.find((f) => f.slug === first(params.faculty)) ?? null;
  const facultyId = selected?.id ?? null;
  const tab = paymentTabOf(first(params.tab));
  const currentMonth = algiersMonth(now);
  const month = parseMonth(first(params.month), now);
  const history = historyStateFromParams(params);

  const [thisMonth, proofs, historyResult, revenue] = await Promise.all([
    getRevenueSummary(currentMonth, facultyId),
    tab === "queue" ? listPendingProofs(facultyId ?? undefined) : null,
    tab === "history" ? listProofHistory(history, facultyId) : null,
    tab === "history" && month !== currentMonth ? getRevenueSummary(month, facultyId) : null,
  ]);
  return { params, faculties, selected, tab, now, currentMonth, history, thisMonth, proofs, historyResult, revenue: revenue ?? thisMonth };
}

async function PaymentsFrame({ searchParams }: { searchParams: Promise<Params> }) {
  const data = await loadPayments(searchParams);
  const { faculties, selected, tab, now, thisMonth } = data;
  const pending = selected ? selected.pending : faculties.reduce((sum, f) => sum + f.pending, 0);
  const approved = thisMonth.current.count;

  return (
    <AdminPage
      breadcrumb={[{ label: "Toutes les facultés", href: ADMIN_ROOT }, { label: "Paiements" }]}
      title={selected ? `Paiements · ${selected.name}` : "Paiements"}
      summary={[
        `${pending} en attente`,
        `${approved} approuvé${approved > 1 ? "s" : ""} ce mois`,
        `${formatPrice(thisMonth.current.amount)} ce mois`,
      ].join(" · ")}
    >
      {faculties.length > 1 && <FacultyChips faculties={faculties} selected={selected} tab={tab} total={faculties.reduce((s, f) => s + f.pending, 0)} />}

      <UrlTabs
        tabs={PAYMENT_TABS}
        labels={{ queue: `À vérifier (${pending})`, history: "Historique" }}
        defaultTab="queue"
        tab={tab}
        keep={{ faculty: selected?.slug ?? null }}
      >
        {tab === "queue" && data.proofs && <ProofQueue key={selected?.slug ?? "all"} proofs={data.proofs} facultyName={selected?.name ?? null} now={now.getTime()} />}
        {tab === "history" && data.historyResult && (
          <div className="grid gap-6">
            <RevenueStrip
              revenue={data.revenue}
              currentMonth={data.currentMonth}
              monthHref={(month) => withParams(data.params, { month: month === data.currentMonth ? null : month, page: null })}
              facultyName={selected?.name ?? null}
            />
            <ProofHistoryTable
              result={data.historyResult}
              size={data.history.size}
              filtered={isTableFiltered(data.history) || data.history.from !== null || data.history.to !== null}
              facultySelected={selected !== null}
              now={now.getTime()}
            />
          </div>
        )}
      </UrlTabs>
    </AdminPage>
  );
}

/** The current URL with some params changed (`null` removes one). */
function withParams(params: Params, updates: Record<string, string | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    const v = first(value);
    if (v) search.set(key, v);
  }
  for (const [key, value] of Object.entries(updates)) {
    if (value) search.set(key, value);
    else search.delete(key);
  }
  const query = search.toString();
  return query ? `${PAYMENTS_PATH}?${query}` : PAYMENTS_PATH;
}

/** One chip per faculty with its pending receipts; they filter both tabs. */
function FacultyChips({ faculties, selected, tab, total }: { faculties: PaymentFaculty[]; selected: PaymentFaculty | null; tab: PaymentTab; total: number }) {
  const href = (slug: string | null) => {
    const search = new URLSearchParams();
    if (slug) search.set("faculty", slug);
    if (tab !== "queue") search.set("tab", tab);
    const query = search.toString();
    return query ? `${PAYMENTS_PATH}?${query}` : PAYMENTS_PATH;
  };
  return (
    <nav aria-label="Filtrer par faculté" className="flex gap-2 overflow-x-auto pb-1">
      <FilterChip href={href(null)} active={!selected} label="Toutes" count={total} />
      {faculties.map((f) => (
        <FilterChip key={f.slug} href={href(f.slug)} active={selected?.slug === f.slug} label={f.isActive ? f.name : `${f.name} (masquée)`} count={f.pending} />
      ))}
    </nav>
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

function PaymentsSkeleton() {
  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6">
      <div className="grid gap-2">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-72" />
      </div>
      <Skeleton className="h-9 w-72 rounded-lg" />
      <DataTableSkeleton label="les reçus" rows={5} />
    </div>
  );
}
