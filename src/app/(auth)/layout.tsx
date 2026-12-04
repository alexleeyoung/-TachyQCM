import { Suspense } from "react";

import { AuthLogo } from "@/components/faculty/AuthLogo";
import { Logo } from "@/components/layout/Logo";
import { getActiveFaculties } from "@/server/faculties";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-svh flex-col items-center bg-background px-4 py-10 sm:justify-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Suspense fallback={<Logo />}>
          <FacultyAwareLogo />
        </Suspense>
        {children}
      </div>
    </main>
  );
}

// The faculty list is cached and identical for everyone; the URL is read on the client
async function FacultyAwareLogo() {
  const faculties = await getActiveFaculties();
  return <AuthLogo faculties={faculties.map(({ slug, name, color }) => ({ slug, name, color }))} />;
}
