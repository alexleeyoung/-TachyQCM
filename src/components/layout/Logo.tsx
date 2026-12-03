import Link from "next/link";

export function Logo({ href = "/dashboard" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* Placeholder mark: a heartbeat line that ends in a check */}
      <span className="flex size-9 items-center justify-center rounded-xl bg-brand/10 ring-1 ring-brand/15">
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
      <span className="hidden text-lg font-bold tracking-tight sm:inline">
        Tachy<span className="text-brand">QCM</span>
      </span>
      <span className="sr-only sm:hidden">TachyQCM</span>
    </Link>
  );
}
