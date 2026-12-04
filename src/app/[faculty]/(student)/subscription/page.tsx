import { Suspense } from "react";

import { EmailVerificationBanner } from "@/components/dashboard/EmailVerificationBanner";
import { CodeRedeemCard } from "@/components/subscription/CodeRedeemCard";
import { ProofRequests } from "@/components/subscription/ProofRequests";
import { PurchaseProvider } from "@/components/subscription/PurchaseProvider";
import { SubscriptionHero } from "@/components/subscription/SubscriptionHero";
import { SubscriptionList } from "@/components/subscription/SubscriptionList";
import { YearOffers } from "@/components/subscription/YearOffers";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { showPaymentDetails } from "@/lib/constants/payment";
import { requireUser } from "@/server/auth";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { getSubscriptionPageData } from "@/server/subscriptions";

export const generateMetadata = facultyMetadata("Abonnement");

type Params = PageProps<"/[faculty]/subscription">["params"];

export default function SubscriptionPage({ params }: PageProps<"/[faculty]/subscription">) {
  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 gap-6">
      <Suspense fallback={<SubscriptionSkeleton />}>
        <SubscriptionContent params={params} />
      </Suspense>
    </div>
  );
}

// Data loading outside the component (the current time is read per request)
async function loadPage(params: Params) {
  const [{ faculty: slug }, user] = await Promise.all([params, requireUser()]);
  const faculty = await resolveFaculty(slug);
  const now = new Date();
  const data = await getSubscriptionPageData(user.id, faculty.id, now);
  return { data, now: now.getTime() };
}

async function SubscriptionContent({ params }: { params: Params }) {
  const { data, now } = await loadPage(params);

  return (
    <>
      <SubscriptionHero data={data} />
      <EmailVerificationBanner />
      <CodeRedeemCard disabled={!data.emailVerified} />
      <SubscriptionList rows={data.subscriptions} now={now} />
      <PurchaseProvider
        years={data.years}
        canUpload={data.emailVerified}
        uploadAvailable={data.receiptUploadAvailable}
        showPaymentDetails={showPaymentDetails()}
      >
        <YearOffers years={data.years} residanatActive={data.residanatActive} />
        <ProofRequests proofs={data.proofs} />
      </PurchaseProvider>
    </>
  );
}

function SubscriptionSkeleton() {
  return (
    <div className="grid gap-6" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;abonnement…</span>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-2xl" />
      {[2, 3].map((cards) => (
        <Card key={cards}>
          <CardHeader>
            <Skeleton className="h-5 w-40" />
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {Array.from({ length: cards }, (_, i) => (
              <Skeleton key={i} className="h-32 w-full rounded-2xl" />
            ))}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
