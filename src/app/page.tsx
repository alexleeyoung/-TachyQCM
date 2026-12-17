import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Suspense } from "react";

import { FacultyPicker } from "@/components/faculty/FacultyPicker";
import { Logo } from "@/components/layout/Logo";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
import { FACULTY_COOKIE } from "@/lib/faculty/paths";
import { PICKER_DESCRIPTION, PICKER_TITLE, siteUrl } from "@/lib/site";
import { getSessionUser } from "@/server/auth";
import { getPickerFaculties, getPickerPersonal } from "@/server/faculties";
import type { PickerFaculty } from "@/types/faculty";

export const metadata: Metadata = {
  title: PICKER_TITLE,
  description: PICKER_DESCRIPTION,
  alternates: { canonical: siteUrl("/") },
  openGraph: { title: PICKER_TITLE, description: PICKER_DESCRIPTION, url: siteUrl("/"), type: "website", locale: "fr_DZ" },
};

/** Faculty picker (decision R1: always shown, also to logged-in students). */
export default async function FacultyPickerPage() {
  // Cached and identical for everyone: part of the static shell
  const faculties = await getPickerFaculties();
  return (
    <div className="flex min-h-svh flex-col bg-background">
      <header className="flex h-16 shrink-0 items-center gap-2 px-4 md:px-8">
        <Logo />
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-5xl gap-8 px-4 pt-6 pb-16 md:px-8 md:pt-10">
        <div className="grid gap-2">
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Choisis ta faculté</h1>
          <p className="max-w-2xl text-muted-foreground">
            Les QCM des examens passés de ta faculté de médecine, corrigés et expliqués, par module, cours et examen.
          </p>
        </div>
        {/* The same list first; the logged-in block ("Continuer avec …", "Abonné") streams in */}
        <Suspense fallback={<FacultyPicker faculties={faculties} personal={null} />}>
          <PersonalPicker faculties={faculties} />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}

async function PersonalPicker({ faculties }: { faculties: PickerFaculty[] }) {
  const [user, cookieStore] = await Promise.all([getSessionUser(), cookies()]);
  const personal = user ? await getPickerPersonal(user.id, cookieStore.get(FACULTY_COOKIE)?.value) : null;
  return <FacultyPicker faculties={faculties} personal={personal} />;
}
