import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";

import { FacultyColor } from "@/components/faculty/FacultyColor";
import { FacultyProvider } from "@/components/faculty/FacultyProvider";
import { isValidFacultySlug } from "@/lib/faculty/slug";
import { canEnterFaculty } from "@/server/access";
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

/**
 * Resolves the faculty of the URL: 404 when unknown. A hidden faculty stays open to staff
 * and to its subscribers (decision A8: hiding never cuts off what a student paid for).
 */
export default async function FacultyLayout({ children, params }: LayoutProps<"/[faculty]">) {
  const { faculty: slug } = await params;
  if (!isValidFacultySlug(slug)) notFound();
  const faculty = await resolveFaculty(slug);

  const content = <FacultyFrame faculty={faculty}>{children}</FacultyFrame>;
  if (faculty.isActive) return content;
  // Reads the session: per request, so behind its own boundary
  return (
    <Suspense fallback={null}>
      <HiddenFacultyGate facultyId={faculty.id}>{content}</HiddenFacultyGate>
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

async function HiddenFacultyGate({ facultyId, children }: { facultyId: string; children: ReactNode }) {
  const user = await getSessionUser();
  if (!(await canEnterFaculty(user, { id: facultyId, isActive: false }))) notFound();
  return children;
}
