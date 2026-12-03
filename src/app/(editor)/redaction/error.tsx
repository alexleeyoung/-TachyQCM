"use client"; // Error boundaries must be Client Components

import { WorkError } from "@/components/work/WorkError";

export default function EditorError({ error, retry }: { error: unknown; retry: () => void }) {
  return <WorkError error={error} retry={retry} />;
}
