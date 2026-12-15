import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeftRight, ArrowRight, BookOpen, CalendarRange, CircleCheck, FileText, ListChecks, Sparkles } from "lucide-react";

import { FacultyEmblem } from "@/components/faculty/FacultyEmblem";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { isStaff } from "@/lib/auth/roles";
import { deName, includedLabel, yearRange } from "@/lib/faculty/labels";
import { PICKER_PATH, facultyPath } from "@/lib/faculty/paths";
import { includedOffers } from "@/lib/faculty/visits";
import { formatDayMonth, formatPrice, plural } from "@/lib/format";
import { facultyDescription, facultyTitle, siteUrl } from "@/lib/site";
import { getSessionUser } from "@/server/auth";
import { getFacultyLanding, resolveFaculty, type FacultySummary } from "@/server/faculties";
import { getVisitableFaculties } from "@/server/visits";
import type { FacultyLanding, LandingLevel } from "@/types/faculty";

type Props = PageProps<"/[faculty]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const faculty = await resolveFaculty((await params).faculty);
  const { totals } = await getFacultyLanding(faculty.id);
  const title = facultyTitle(faculty.name);
  const description = facultyDescription(faculty.name, totals.exams, totals.questions);
  const url = siteUrl(facultyPath(faculty.slug));
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, type: "website", locale: "fr_DZ" },
    // Inactive faculties are only opened by staff
    robots: faculty.isActive ? undefined : { index: false, follow: false },
  };
}

/** Public faculty page (decision I2): offers, numbers, modules per level. Never a question. */
export default function FacultyLandingPage({ params }: Props) {
  // The slug is URL data: read it inside a boundary so navigations show the skeleton at once
  return (
    <Suspense fallback={<LandingSkeleton />}>
      <Landing params={params} />
    </Suspense>
  );
}

function LandingSkeleton() {
  return (
    <div className="flex min-h-svh flex-col bg-background" aria-busy="true">
      <span className="sr-only">Chargement de la faculté…</span>
      <div className="border-b bg-muted/40">
        <div className="mx-auto grid max-w-5xl gap-6 px-4 pt-6 pb-10 md:px-8 md:pt-10">
          <Skeleton className="h-10 w-40" />
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 rounded-2xl" />
            <Skeleton className="h-9 w-72 max-w-full" />
          </div>
          <Skeleton className="h-12 w-full max-w-2xl" />
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-3 px-4 py-10 md:grid-cols-4 md:px-8">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-20 rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

async function Landing({ params }: { params: Props["params"] }) {
  const faculty = await resolveFaculty((await params).faculty);
  // A8: a hidden faculty has no public page; its subscribers (let in by the layout) go to their space
  if (!faculty.isActive) {
    const user = await getSessionUser();
    if (!user || !isStaff(user.role)) redirect(facultyPath(faculty.slug, "/dashboard"));
  }
  // Cached per faculty: identical for everyone
  const landing = await getFacultyLanding(faculty.id);

  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="relative border-b border-faculty/15 bg-faculty/8">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-2 px-4 md:px-8">
          <Logo href={facultyPath(faculty.slug)} faculty={faculty.name} />
          <div className="ml-auto flex items-center gap-1.5">
            <Button asChild variant="ghost" size="sm" className="rounded-xl">
              <Link href={PICKER_PATH}>
                <ArrowLeftRight aria-hidden="true" /> <span className="hidden sm:inline">Changer de faculté</span>
                <span className="sr-only sm:hidden">Changer de faculté</span>
              </Link>
            </Button>
            <ThemeToggle />
          </div>
        </div>
        <Hero faculty={faculty} landing={landing} />
      </header>
      <main className="mx-auto grid w-full max-w-5xl gap-10 px-4 py-10 md:px-8">
        <Numbers landing={landing} />
        <Offers faculty={faculty} levels={landing.levels} />
        <Content faculty={faculty} levels={landing.levels} />
      </main>
    </div>
  );
}

function Hero({ faculty, landing }: { faculty: FacultySummary; landing: FacultyLanding }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 pt-6 pb-10 md:px-8 md:pt-10">
      <div className="flex items-center gap-4">
        <FacultyEmblem faculty={faculty} size="lg" />
        <div className="min-w-0">
          <p className="eyebrow">QCM médecine {faculty.name}</p>
          <h1 className="text-2xl font-bold tracking-tight md:text-4xl">{faculty.fullName}</h1>
        </div>
      </div>
      <p className="max-w-2xl text-muted-foreground">
        Les annales des examens de la faculté {deName(faculty.name)}, classées par module, cours et examen, avec les
        corrections et les explications.
        {landing.totals.latestExamYear && ` Jusqu'aux examens de ${landing.totals.latestExamYear}.`}
      </p>
      <Suspense fallback={<LoggedOutActions slug={faculty.slug} />}>
        <Actions slug={faculty.slug} />
      </Suspense>
    </div>
  );
}

// Logged in: straight to their space; logged out: create an account (lands on this faculty's offers)
async function Actions({ slug }: { slug: string }) {
  const user = await getSessionUser();
  if (!user) return <LoggedOutActions slug={slug} />;
  return (
    <div className="flex flex-wrap gap-3">
      <Button asChild size="lg" className="h-12 rounded-xl px-6">
        <Link href={facultyPath(slug, "/dashboard")}>
          Accéder à mon espace <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </div>
  );
}

function LoggedOutActions({ slug }: { slug: string }) {
  const callbackUrl = encodeURIComponent(facultyPath(slug, "/dashboard"));
  return (
    <div className="flex flex-wrap gap-3">
      <Button asChild size="lg" className="h-12 rounded-xl px-6">
        <Link href={`/register?faculty=${slug}`}>
          Créer un compte <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
      <Button asChild size="lg" variant="outline" className="h-12 rounded-xl px-6">
        <Link href={`/login?callbackUrl=${callbackUrl}`}>Se connecter</Link>
      </Button>
    </div>
  );
}

function Numbers({ landing }: { landing: FacultyLanding }) {
  const { totals } = landing;
  const items = [
    { icon: BookOpen, label: "modules", value: totals.modules },
    { icon: FileText, label: "examens", value: totals.exams },
    { icon: ListChecks, label: "questions", value: totals.questions },
    { icon: CalendarRange, label: "dernière année d'examen", value: totals.latestExamYear ?? "–" },
  ];
  return (
    <section aria-label="En chiffres">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {items.map((item) => (
          <div key={item.label} className="grid gap-1 rounded-2xl border bg-card p-4 shadow-card dark:shadow-none">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <item.icon className="size-3.5 text-faculty" aria-hidden="true" /> {item.label}
            </dt>
            <dd className="text-2xl font-bold tabular-nums">{item.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Offers({ faculty, levels }: { faculty: FacultySummary; levels: LandingLevel[] }) {
  if (levels.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed p-8 text-center text-muted-foreground">
        Cette faculté ouvre bientôt.
      </p>
    );
  }
  const years = levels.filter((l) => !l.unlocksAllYears);
  // "+ la 3ème année d'Oran" with one year, "+ les 6 années d'Alger" with several
  const unlocked = years.length === 1 ? `la ${years[0].name}` : `les ${years.length} années`;
  return (
    <section aria-labelledby="offers-title" className="grid gap-4">
      <h2 id="offers-title" className="text-xl font-semibold tracking-tight">
        Les offres {deName(faculty.name)}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {levels.map((level) => (
          <li key={level.id} className="grid gap-2 rounded-2xl border bg-card p-4 shadow-card dark:shadow-none">
            <p className="font-semibold">{level.name}</p>
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className="text-2xl font-bold tabular-nums">{formatPrice(level.price)}</span>
              <span className="text-sm text-muted-foreground">/ an</span>
              {level.price < level.regularPrice && (
                <s className="text-sm text-muted-foreground tabular-nums">{formatPrice(level.regularPrice)}</s>
              )}
            </p>
            {level.promoEndsAt && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-faculty">
                <Sparkles className="size-3.5" aria-hidden="true" /> Prix de lancement jusqu&apos;au{" "}
                {formatDayMonth(level.promoEndsAt)}
              </p>
            )}
            <p className="text-sm text-muted-foreground">
              {level.unlocksAllYears
                ? years.length > 0
                  ? `Le Résidanat + ${unlocked} ${deName(faculty.name)}`
                  : `Le Résidanat ${deName(faculty.name)}`
                : `Tous les examens de ${level.name} ${deName(faculty.name)}`}
            </p>
            {/* The cards are cached for everyone: the logged-in "Inclus" note streams in per user */}
            <Suspense fallback={null}>
              <IncludedNote facultyId={faculty.id} level={level} />
            </Suspense>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** V5: a level the logged-in student already opens from another faculty ("Inclus avec ton abonnement …"). */
async function IncludedNote({ facultyId, level }: { facultyId: string; level: LandingLevel }) {
  const user = await getSessionUser();
  if (!user) return null;
  const included = includedOffers(await getVisitableFaculties(user.id), facultyId).get(level.id);
  if (!included) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs font-medium text-success">
      <CircleCheck className="size-3.5 shrink-0" aria-hidden="true" /> {includedLabel(level.name, included.facultyName)}
    </p>
  );
}

function Content({ faculty, levels }: { faculty: FacultySummary; levels: LandingLevel[] }) {
  const withModules = levels.filter((l) => l.modules.some((m) => m.exams > 0));
  if (withModules.length === 0) return null;
  return (
    <section aria-labelledby="content-title" className="grid gap-4">
      <h2 id="content-title" className="text-xl font-semibold tracking-tight">
        Les annales {deName(faculty.name)}
      </h2>
      <div className="grid gap-4 md:grid-cols-2">
        {withModules.map((level) => (
          <Card key={level.id}>
            <CardHeader>
              <CardTitle className="text-base">QCM {level.name} · {faculty.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y text-sm">
                {level.modules
                  .filter((m) => m.exams > 0)
                  .map((m) => {
                    const years = yearRange(m.fromYear, m.toYear);
                    return (
                      <li key={m.id} className="flex flex-wrap justify-between gap-x-3 py-2 first:pt-0 last:pb-0">
                        <span className="font-medium">{m.name}</span>
                        <span className="text-muted-foreground tabular-nums">
                          {plural(m.exams, "examen")}
                          {years && ` · ${years}`}
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </section>
  );
}
