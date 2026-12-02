import Link from "next/link";
import { ArrowRight, FileText, ListChecks, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LinkPendingIcon } from "@/components/shared/LinkPending";
import { cn } from "@/lib/utils";

interface SessionAction {
  title: string;
  description: string;
  href: string;
  cta: string;
  icon: LucideIcon;
  chip: string;
  tint: string;
}

const SESSION_ACTIONS: SessionAction[] = [
  {
    title: "Session par QCM",
    description: "Choisis tes cours, tes années et tes types de questions",
    href: "/sessions/new/qcm",
    cta: "Créer une session",
    icon: ListChecks,
    chip: "bg-qcm/12 text-qcm ring-qcm/20",
    tint: "from-qcm/8",
  },
  {
    title: "Session par examen",
    description: "Refais un examen complet : P1 à P6, rattrapage",
    href: "/sessions/new/exam",
    cta: "Choisir un examen",
    icon: FileText,
    chip: "bg-qcs/12 text-qcs ring-qcs/20",
    tint: "from-qcs/8",
  },
];

export function NewSessionCards() {
  return (
    <section
      aria-label="Nouvelle session"
      className="grid gap-3 sm:grid-cols-2 md:gap-4 motion-safe:animate-rise-in motion-safe:[animation-delay:60ms]"
    >
      {SESSION_ACTIONS.map((action) => (
        <Card
          key={action.href}
          className={cn(
            "gap-4 bg-linear-to-br via-card to-card px-(--card-spacing) transition-[translate,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:shadow-card-hover motion-reduce:hover:translate-y-0",
            action.tint,
          )}
        >
          <div className="flex items-start gap-4">
            <span
              className={cn("flex size-12 shrink-0 items-center justify-center rounded-xl ring-1", action.chip)}
            >
              <action.icon className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg font-semibold tracking-tight">{action.title}</h2>
              <p className="text-sm text-muted-foreground">{action.description}</p>
            </div>
          </div>
          <Button asChild size="lg" className="w-full rounded-xl sm:w-fit sm:self-end">
            <Link href={action.href}>
              {action.cta}{" "}
              <LinkPendingIcon>
                <ArrowRight />
              </LinkPendingIcon>
            </Link>
          </Button>
        </Card>
      ))}
    </section>
  );
}
