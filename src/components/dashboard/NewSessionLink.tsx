"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { LinkPendingIcon } from "@/components/shared/LinkPending";

interface NewSessionLinkProps {
  href: string;
  label: string;
}

/** The CTA of a new-session card (also the Suspense fallback, without the year). */
export function NewSessionLink({ href, label }: NewSessionLinkProps) {
  return (
    <Button asChild size="lg" className="w-full rounded-xl sm:w-fit sm:self-end">
      <Link href={href}>
        {label}{" "}
        <LinkPendingIcon>
          <ArrowRight />
        </LinkPendingIcon>
      </Link>
    </Button>
  );
}

/**
 * Same link carrying the year selected in the top bar (?year=), so the builder opens on it.
 * Reads the URL only (no shell context): it also renders in the shell skeleton.
 * The builder validates the year anyway.
 */
export function NewSessionYearLink({ href, label }: NewSessionLinkProps) {
  const year = useSearchParams().get("year");
  return <NewSessionLink href={year ? `${href}?year=${encodeURIComponent(year)}` : href} label={label} />;
}
