import { Suspense } from "react";
import type { Metadata } from "next";

import { WorkShell } from "@/components/work/WorkShell";
import { WorkShellSkeleton } from "@/components/work/WorkSkeletons";

export const metadata: Metadata = {
  title: { template: "Questions · %s · TachyQCM", default: "Questions · TachyQCM" },
};

// Question workspace: sub admins (and admins), never students. The shell checks it.
export default function EditorLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<WorkShellSkeleton area="editor" />}>
      <WorkShell area="editor">{children}</WorkShell>
    </Suspense>
  );
}
