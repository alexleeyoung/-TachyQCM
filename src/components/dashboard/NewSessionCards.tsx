import Link from "next/link";
import { ArrowRight, FileText, ListChecks, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SessionAction {
  title: string;
  description: string;
  href: string;
  cta: string;
  icon: LucideIcon;
  accent: string;
}

const SESSION_ACTIONS: SessionAction[] = [
  {
    title: "Session par QCM",
    description: "Choisis tes cours, tes années et tes types de questions",
    href: "/sessions/new/qcm",
    cta: "Créer une session",
    icon: ListChecks,
    accent: "bg-qcm/10 text-qcm",
  },
  {
    title: "Session par examen",
    description: "Refais un examen complet : P1 à P6, rattrapage",
    href: "/sessions/new/exam",
    cta: "Choisir un examen",
    icon: FileText,
    accent: "bg-qcs/10 text-qcs",
  },
];

export function NewSessionCards() {
  return (
    <section aria-label="Nouvelle session" className="grid gap-3 sm:grid-cols-2">
      {SESSION_ACTIONS.map((action) => (
        <Card key={action.href} className="gap-3 px-4 sm:px-5">
          <div className="flex items-start gap-3">
            <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-lg", action.accent)}>
              <action.icon className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-semibold">{action.title}</h2>
              <p className="text-sm text-muted-foreground">{action.description}</p>
            </div>
          </div>
          <Button asChild className="w-full sm:w-fit sm:self-end">
            <Link href={action.href}>
              {action.cta} <ArrowRight />
            </Link>
          </Button>
        </Card>
      ))}
    </section>
  );
}
