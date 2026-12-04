"use client";

import Link from "next/link";
import type { ComponentProps } from "react";

import { useFacultyPath } from "@/components/faculty/FacultyProvider";

/**
 * A link to a student page of the current faculty: `href="/dashboard"` → `/alger/dashboard`.
 * Lets server components link without knowing the faculty.
 */
export function FacultyLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href"> & { href: string }) {
  const path = useFacultyPath();
  return <Link href={path(href)} {...props} />;
}
