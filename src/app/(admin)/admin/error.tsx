"use client"; // Error boundaries must be Client Components

import { WorkError } from "@/components/work/WorkError";

export default function AdminError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkError error={error} retry={retry} />;
}
