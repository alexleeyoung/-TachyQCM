import Link from "next/link";

export function Logo() {
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {/* Placeholder mark: a heartbeat line that ends in a check */}
      <svg
        viewBox="0 0 32 24"
        className="h-6 w-8 text-brand"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M1 13h6l3-8 4 15 3-9h4l3 4 7-9" />
      </svg>
      <span className="hidden text-lg font-semibold tracking-tight sm:inline">
        Tachy<span className="text-brand">QCM</span>
      </span>
      <span className="sr-only sm:hidden">TachyQCM</span>
    </Link>
  );
}
