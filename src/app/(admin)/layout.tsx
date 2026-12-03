import { Suspense } from "react";
import type { Metadata } from "next";

import { WorkShell } from "@/components/work/WorkShell";
import { WorkShellSkeleton } from "@/components/work/WorkSkeletons";

export const metadata: Metadata = {
  title: { template: "Admin · %s · TachyQCM", default: "Admin · TachyQCM" },
};

// Admin panel: admins only (the shell checks it; sub admins are sent to /redaction).
export default function AdminLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<WorkShellSkeleton area="admin" />}>
      <WorkShell area="admin">{children}</WorkShell>
    </Suspense>
  );
}
