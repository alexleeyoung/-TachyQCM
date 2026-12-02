import type { Metadata } from "next";
import { Suspense } from "react";

import { EmailVerificationBanner } from "@/components/dashboard/EmailVerificationBanner";
import { CodeRedeemCard } from "@/components/subscription/CodeRedeemCard";
import { ProofRequests } from "@/components/subscription/ProofRequests";
import { SubscriptionList } from "@/components/subscription/SubscriptionList";
import { YearOffers } from "@/components/subscription/YearOffers";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { showPaymentDetails } from "@/lib/constants/payment";
import { formatDate } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { getSubscriptionPageData } from "@/server/subscriptions";
import type { SubscriptionPageData } from "@/types/subscription";

export const metadata: Metadata = { title: "Abonnement · TachyQCM" };

export default function SubscriptionPage() {
  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6">
      <Suspense fallback={<SubscriptionSkeleton />}>
        <SubscriptionContent />
      </Suspense>
    </div>
  );
}

// Data loading outside the component (the current time is read per request)
async function loadPage() {
  const user = await requireUser();
  const now = new Date();
  const data = await getSubscriptionPageData(user.id, now);
  return { data, now: now.getTime() };
}

function summary(data: SubscriptionPageData): string {
  const active = data.subscriptions.filter((s) => s.status !== "expired");
  if (active.length === 0) return "Aucune année active pour le moment.";
  const next = active.reduce((a, b) => (a.coverageEnd < b.coverageEnd ? a : b));
  const count = active.length === 1 ? "1 année active" : `${active.length} années actives`;
  return `${count} · prochaine expiration le ${formatDate(next.coverageEnd)}`;
}

async function SubscriptionContent() {
  const { data, now } = await loadPage();

  return (
    <>
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Abonnement</h1>
        <p className="text-sm text-muted-foreground">{summary(data)}</p>
      </header>
      <EmailVerificationBanner />
      <CodeRedeemCard disabled={!data.emailVerified} />
      <SubscriptionList rows={data.subscriptions} now={now} />
      <YearOffers
        years={data.years}
        residanatActive={data.residanatActive}
        canUpload={data.emailVerified}
        uploadAvailable={data.receiptUploadAvailable}
        showPaymentDetails={showPaymentDetails()}
      />
      <ProofRequests proofs={data.proofs} />
    </>
  );
}

function SubscriptionSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;abonnement…</span>
      <div className="grid gap-2">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-4 w-64" />
      </div>
      {[2, 3, 4].map((lines) => (
        <Card key={lines}>
          <CardHeader>
            <Skeleton className="h-5 w-36" />
          </CardHeader>
          <CardContent className="grid gap-3">
            {Array.from({ length: lines }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
