import { Skeleton } from "@/components/ui/skeleton";

interface GreetingProps {
  firstName: string;
  yearName: string | null;
}

export function Greeting({ firstName, yearName }: GreetingProps) {
  return (
    <div className="space-y-1">
      <h1 className="text-2xl font-semibold tracking-tight">Bonjour {firstName} 👋</h1>
      <p className="text-sm text-muted-foreground">
        Prêt pour une session ?{yearName && ` · ${yearName}`}
      </p>
    </div>
  );
}

export function GreetingSkeleton() {
  return (
    <div className="space-y-2">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-56" />
    </div>
  );
}
