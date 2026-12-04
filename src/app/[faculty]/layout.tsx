import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { FacultyColor } from "@/components/faculty/FacultyColor";
import { FacultyProvider } from "@/components/faculty/FacultyProvider";
import { isStaff } from "@/lib/auth/roles";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { getSessionUser } from "@/server/auth";
import { getActiveFaculties, resolveFaculty, type FacultySummary } from "@/server/faculties";

// Active faculties are prerendered (Cache Components needs at least one param to
// validate the route); other slugs render on their first request.
export async function generateStaticParams() {
  const faculties = await getActiveFaculties();
  return faculties.length > 0 ? faculties.map((f) => ({ faculty: f.slug })) : [{ faculty: "alger" }];
}

// Everything below needs the faculty (provider, colors), so entering a faculty waits for this
// cached lookup; moves between pages of the same faculty keep the layout and stay instant.
export const instant = false;

/** Resolves the faculty of the URL: 404 when unknown, or inactive for anyone but staff. */
export default async function FacultyLayout({ children, params }: LayoutProps<"/[faculty]">) {
  const { faculty: slug } = await params;
  if (!isValidFacultySlug(slug)) notFound();
  const faculty = await resolveFaculty(slug);

  const content = <FacultyFrame faculty={faculty}>{children}</FacultyFrame>;
  if (faculty.isActive) return content;
  // Reads the session: per request, so behind its own boundary
  return (
    <Suspense fallback={null}>
      <StaffOnly>{content}</StaffOnly>
    </Suspense>
  );
}

function FacultyFrame({ faculty, children }: { faculty: FacultySummary; children: ReactNode }) {
  const { id, slug, name, fullName, code, color, emblemKey } = faculty;
  return (
    <FacultyProvider faculty={{ id, slug, name, fullName, code, color, emblemKey }}>
      <FacultyColor color={color} />
      {/* `contents`: no box of its own, the color variables still inherit */}
      <div data-faculty-color={color} className="contents">
        {children}
      </div>
    </FacultyProvider>
  );
}

async function StaffOnly({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  if (!user || !isStaff(user.role)) notFound();
  return children;
}
