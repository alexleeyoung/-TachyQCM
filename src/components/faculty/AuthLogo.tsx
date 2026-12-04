"use client";

import { useSearchParams } from "next/navigation";

import { Logo } from "@/components/layout/Logo";
import { facultyPath, facultySlugOfPath } from "@/lib/faculty/paths";
import type { FacultyRef } from "@/types/faculty";

/**
 * Logo of the auth pages: with the faculty under it when the page was opened from a
 * faculty (`?faculty=oran` from a landing page, or `?callbackUrl=/oran/…` from the proxy).
 */
export function AuthLogo({ faculties }: { faculties: Pick<FacultyRef, "slug" | "name" | "color">[] }) {
  const params = useSearchParams();
  const slug = params.get("faculty") ?? facultySlugOfPath(params.get("callbackUrl") ?? "");
  const faculty = slug ? faculties.find((f) => f.slug === slug) : undefined;
  if (!faculty) return <Logo />;
  return (
    <span data-faculty-color={faculty.color} className="contents">
      <Logo href={facultyPath(faculty.slug)} faculty={faculty.name} />
    </span>
  );
}
