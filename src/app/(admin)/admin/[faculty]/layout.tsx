import type { Metadata } from "next";

import { FacultyColor, RememberAdminFaculty } from "@/components/faculty/FacultyColor";
import { FacultyProvider } from "@/components/faculty/FacultyProvider";
import { WorkPathsProvider } from "@/components/work/WorkPathsProvider";
import { resolveAdminFaculty } from "@/server/admin/resolve-faculty";
import { getActiveFaculties } from "@/server/faculties";

// Active faculties are prerendered (Cache Components needs at least one param to
// validate the route); hidden ones render on their first request.
export async function generateStaticParams() {
  const faculties = await getActiveFaculties();
  return faculties.length > 0 ? faculties.map((f) => ({ faculty: f.slug })) : [{ faculty: "alger" }];
}

// Everything below needs the faculty (provider, scoped queries)
export const instant = false;

export async function generateMetadata({ params }: LayoutProps<"/admin/[faculty]">): Promise<Metadata> {
  const faculty = await resolveAdminFaculty((await params).faculty);
  return { title: { template: `Admin · %s · ${faculty.name} · TachyQCM`, default: `Admin · ${faculty.name} · TachyQCM` } };
}

/**
 * `/admin/<slug>/…`: the faculty an admin works in (hidden ones included: admins prepare
 * them), 404 when unknown. The shell (`(admin)/layout`) already checked the admin role.
 */
export default async function AdminFacultyLayout({ children, params }: LayoutProps<"/admin/[faculty]">) {
  const { id, slug, name, fullName, code, color, emblemKey } = await resolveAdminFaculty((await params).faculty);
  return (
    <FacultyProvider faculty={{ id, slug, name, fullName, code, color, emblemKey }}>
      <FacultyColor color={color} />
      <RememberAdminFaculty slug={slug} />
      {/* `contents`: no box of its own, the color variables still inherit */}
      <div data-faculty-color={color} className="contents">
        <WorkPathsProvider area="admin" slug={slug}>
          {children}
        </WorkPathsProvider>
      </div>
    </FacultyProvider>
  );
}
