import Link from "next/link";

import { LogoMark } from "@/components/brand/LogoMark";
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
      <LogoMark className="size-9 shrink-0" />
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
