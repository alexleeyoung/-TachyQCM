import { Suspense } from "react";

import { EmailVerificationBanner } from "@/components/dashboard/EmailVerificationBanner";
import { CodeRedeemCard } from "@/components/subscription/CodeRedeemCard";
import { OtherFaculties } from "@/components/subscription/OtherFaculties";
import { ProofRequests } from "@/components/subscription/ProofRequests";
import { PurchaseProvider } from "@/components/subscription/PurchaseProvider";
import { SubscriptionHero } from "@/components/subscription/SubscriptionHero";
import { SubscriptionList } from "@/components/subscription/SubscriptionList";
import { TrialOfferCard } from "@/components/trial/TrialOfferCard";
import { YearOffers } from "@/components/subscription/YearOffers";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { showPaymentDetails } from "@/lib/constants/payment";
import { requireUser } from "@/server/auth";
import { resolveFaculty } from "@/server/faculties";
import { facultyMetadata } from "@/server/faculty-metadata";
import { otherFaculties } from "@/lib/faculty/visits";
import { getSubscriptionPageData } from "@/server/subscriptions";
import { getVisitableFaculties } from "@/server/visits";

export const generateMetadata = facultyMetadata("Abonnement");

type Params = PageProps<"/[faculty]/subscription">["params"];
type SearchParams = PageProps<"/[faculty]/subscription">["searchParams"];

export default function SubscriptionPage({ params, searchParams }: PageProps<"/[faculty]/subscription">) {
  return (
    <div className="mx-auto grid w-full max-w-5xl min-w-0 gap-6">
      <Suspense fallback={<SubscriptionSkeleton />}>
        <SubscriptionContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// Data loading outside the component (the current time is read per request).
// The user and the faculty are resolved together, then both lists load in parallel.
async function loadPage(params: Params) {
  const [faculty, user] = await Promise.all([params.then((p) => resolveFaculty(p.faculty)), requireUser()]);
  const now = new Date();
  // Visits: offers already open from another faculty ("Inclus") and "Tes autres facultés"
  const visits = await getVisitableFaculties(user.id);
  const data = await getSubscriptionPageData(user.id, faculty.id, now, visits);
  return { faculty, data, others: otherFaculties(visits, faculty.id), now: now.getTime() };
}

async function SubscriptionContent({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const [{ faculty, data, others, now }, query] = await Promise.all([loadPage(params), searchParams]);
  // "Activer mon abonnement" of the trial popups: opens the drawer of that year
  const buy = typeof query.buy === "string" && data.years.some((y) => y.id === query.buy) ? query.buy : null;

  return (
    <>
      <SubscriptionHero data={data} faculty={faculty} />
      <EmailVerificationBanner />
      <CodeRedeemCard disabled={!data.emailVerified} />
      <SubscriptionList rows={data.subscriptions} now={now} facultyName={faculty.name} />
      <PurchaseProvider
        years={data.years}
        canUpload={data.emailVerified}
        uploadAvailable={data.receiptUploadAvailable}
        showPaymentDetails={showPaymentDetails()}
        initialYearId={buy}
      >
        {/* Free trial (part 2): shown only to students who can still start it here */}
        <TrialOfferCard />
        <YearOffers years={data.years} residanatActive={data.residanatActive} />
        <ProofRequests proofs={data.proofs} />
      </PurchaseProvider>
      <OtherFaculties faculties={others} />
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
