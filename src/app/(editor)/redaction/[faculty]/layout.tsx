import type { Metadata } from "next";

import { FacultyColor } from "@/components/faculty/FacultyColor";
import { FacultyProvider } from "@/components/faculty/FacultyProvider";
import { WorkPathsProvider } from "@/components/work/WorkPathsProvider";
import { requireFacultyAccess } from "@/server/auth";
import { getActiveFaculties, getFacultyBySlug } from "@/server/faculties";

// Active faculties are prerendered (Cache Components needs at least one param to
// validate the route); hidden ones render on their first request.
export async function generateStaticParams() {
  const faculties = await getActiveFaculties();
  return faculties.length > 0 ? faculties.map((f) => ({ faculty: f.slug })) : [{ faculty: "alger" }];
}

// Everything below needs the faculty and the staff member's assignments
export const instant = false;

export async function generateMetadata({ params }: LayoutProps<"/redaction/[faculty]">): Promise<Metadata> {
  const faculty = await getFacultyBySlug((await params).faculty);
  const name = faculty?.name ?? "Faculté";
  return { title: { template: `Questions · %s · ${name} · TachyQCM`, default: `Questions · ${name} · TachyQCM` } };
}

/**
 * `/redaction/<slug>/…`: a faculty this staff member works on (F4). Checked on every
 * request, so a removed assignment takes effect at once (E4); refused sub admins go
 * back to `/redaction`.
 */
export default async function EditorFacultyLayout({ children, params }: LayoutProps<"/redaction/[faculty]">) {
  const { faculty } = await requireFacultyAccess("editor.access", (await params).faculty);
  const { id, slug, name, fullName, code, color, emblemKey } = faculty;
  return (
    <FacultyProvider faculty={{ id, slug, name, fullName, code, color, emblemKey }}>
      <FacultyColor color={color} />
      {/* `contents`: no box of its own, the color variables still inherit */}
      <div data-faculty-color={color} className="contents">
        <WorkPathsProvider area="editor" slug={slug}>
          {children}
        </WorkPathsProvider>
      </div>
    </FacultyProvider>
  );
}
