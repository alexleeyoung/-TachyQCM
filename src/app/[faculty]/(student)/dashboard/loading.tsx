import { DashboardSkeleton } from "@/components/dashboard/DashboardLayout";

// Shown instantly when navigating to /dashboard from another page.
export default function DashboardLoading() {
  return <DashboardSkeleton />;
}
