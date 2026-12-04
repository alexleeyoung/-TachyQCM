import "server-only";

import type { Metadata } from "next";

import { getFacultyBySlug } from "@/server/faculties";

/** Title of a student page: "Tableau de bord · Alger · TachyQCM" (robots: noindex comes from the layout). */
export function pageTitle(page: string, facultyName: string | undefined): string {
  return facultyName ? `${page} · ${facultyName} · TachyQCM` : `${page} · TachyQCM`;
}

/** `generateMetadata` for a page under `/[faculty]` (faculty lookup is cached). */
export function facultyMetadata(page: string) {
  return async ({ params }: { params: Promise<{ faculty: string }> }): Promise<Metadata> => {
    const { faculty } = await params;
    return { title: pageTitle(page, (await getFacultyBySlug(faculty))?.name) };
  };
}
