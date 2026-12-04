// Public site helpers: absolute URLs, sitemap and robots rules, SEO texts. Pure.

import type { MetadataRoute } from "next";

import { PICKER_PATH, STUDENT_SECTIONS, facultyPath } from "@/lib/faculty/paths";
import { deName } from "@/lib/faculty/labels";

export function siteBase(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
}

export function siteUrl(path: string): string {
  return `${siteBase()}${path}`;
}

/** `/` and every active faculty's landing page (inactive faculties are left out). */
export function buildSitemap(
  faculties: { slug: string; isActive: boolean }[],
  base: string = siteBase(),
): MetadataRoute.Sitemap {
  return [
    { url: `${base}${PICKER_PATH}`, changeFrequency: "weekly", priority: 1 },
    ...faculties
      .filter((f) => f.isActive)
      .map((f) => ({ url: `${base}${facultyPath(f.slug)}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}

/** Public: the picker and the faculty pages. Private: staff areas, API, account and student pages. */
export function buildRobots(base: string = siteBase()): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/redaction",
        "/api",
        "/settings",
        "/continue",
        ...STUDENT_SECTIONS.map((section) => `/*/${section}`),
      ],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}

export const PICKER_TITLE = "QCM médecine Algérie – annales de la 1ère à la 6ème année et Résidanat | TachyQCM";
export const PICKER_DESCRIPTION =
  "Les QCM des examens passés de ta faculté de médecine, classés par module, cours et examen, avec corrections et explications. Choisis ta faculté.";

export function facultyTitle(name: string): string {
  return `QCM médecine ${name} – annales 1ère à 6ème année et Résidanat | TachyQCM`;
}

export function facultyDescription(name: string, exams: number, questions: number): string {
  const numbers = exams > 0 ? ` ${exams} examens et ${questions} questions corrigées,` : "";
  return `Les QCM des examens passés de la faculté de médecine ${deName(name)} :${numbers} classés par module, cours et année. Entraîne-toi par cours ou par examen complet.`;
}
