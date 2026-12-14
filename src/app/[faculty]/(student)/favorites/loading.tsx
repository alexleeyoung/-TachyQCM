import { FavoritesSkeleton } from "@/components/favorites/FavoritesSkeleton";

export default function Loading() {
  return (
    <div className="mx-auto grid w-full max-w-3xl min-w-0 gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Favoris</h1>
      </div>
      <FavoritesSkeleton />
    </div>
  );
}
