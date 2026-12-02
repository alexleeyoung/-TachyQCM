import { Skeleton } from "@/components/ui/skeleton";
import { formatLongDate } from "@/lib/format";

interface GreetingProps {
  firstName: string;
  yearName: string | null;
  now: number;
}

export function Greeting({ firstName, yearName, now }: GreetingProps) {
  return (
    <div className="space-y-2 motion-safe:animate-rise-in">
      <p className="eyebrow flex items-center gap-2">
        <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
        {formatLongDate(now)}
      </p>
      <h1 className="text-3xl font-bold tracking-tight md:text-[2rem]">Bonjour {firstName} 👋</h1>
      <p className="text-base text-muted-foreground">
        Prêt pour une session ?{yearName && ` · ${yearName}`}
      </p>
    </div>
  );
}

export function GreetingSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true">
      <span className="sr-only">Chargement de l&apos;accueil…</span>
      <Skeleton className="h-3 w-36" />
      <Skeleton className="h-9 w-56" />
      <Skeleton className="h-5 w-64" />
    </div>
  );
}
