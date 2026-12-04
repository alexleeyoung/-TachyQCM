import Link from "next/link";

import { PICKER_PATH } from "@/lib/faculty/paths";

interface LogoProps {
  href?: string;
  /** Faculty name shown under "TachyQCM", in the faculty color (inside a `data-faculty-color` element). */
  faculty?: string;
  /** Hide the faculty line on phones (the top bar's faculty switcher already shows it). */
  facultyFromSm?: boolean;
}

export function Logo({ href = PICKER_PATH, faculty, facultyFromSm = false }: LogoProps) {
  return (
    <Link
      href={href}
      aria-label={faculty ? `TachyQCM ${faculty}` : undefined}
      className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* Placeholder mark: a heartbeat line that ends in a check */}
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand/10 ring-1 ring-brand/15">
        <svg
          viewBox="0 0 32 24"
          className="h-5 w-6 text-brand"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M1 13h6l3-8 4 15 3-9h4l3 4 7-9" />
        </svg>
      </span>
      {faculty ? (
        // The faculty line stays visible on phones (it is where the student is), unless the switcher shows it
        <span className="flex flex-col leading-none" aria-hidden="true">
          <span className="hidden text-lg font-bold tracking-tight sm:inline">
            Tachy<span className="text-brand">QCM</span>
          </span>
          <span
            className={`text-[0.8125rem] font-semibold tracking-wide text-faculty [font-variant-caps:all-small-caps] sm:mt-0.5 sm:inline sm:text-xs ${facultyFromSm ? "hidden" : ""}`}
          >
            {faculty}
          </span>
        </span>
      ) : (
        <>
          <span className="hidden text-lg font-bold tracking-tight sm:inline">
            Tachy<span className="text-brand">QCM</span>
          </span>
          <span className="sr-only sm:hidden">TachyQCM</span>
        </>
      )}
    </Link>
  );
}
