import { ProfilePageSkeleton } from "@/components/profile/ProfilePageSkeleton";

export default function Loading() {
  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-6">
      <ProfilePageSkeleton />
    </div>
  );
}
