"use client";

import { useFaculty } from "@/components/faculty/FacultyProvider";
import { Logo } from "@/components/layout/Logo";
import { facultyPath } from "@/lib/faculty/paths";

/** "TachyQCM" with the current faculty under it, linking to the faculty's dashboard. */
export function FacultyLogo({ href = "/dashboard", facultyFromSm = false }: { href?: string; facultyFromSm?: boolean }) {
  const { slug, name } = useFaculty();
  return <Logo href={facultyPath(slug, href)} faculty={name} facultyFromSm={facultyFromSm} />;
}
