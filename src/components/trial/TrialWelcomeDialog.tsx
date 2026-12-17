"use client";

import { ArrowLeft, ArrowRight, Check, CircleCheck, Globe, ListChecks, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";

import { startTrialAction } from "@/actions/trial";
import { LogoMark } from "@/components/brand/LogoMark";
import { TrialDialogShell } from "@/components/trial/TrialDialogShell";
import { TrialLevelStep } from "@/components/trial/TrialLevelStep";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { facultyPath } from "@/lib/faculty/paths";
import { trialEndText } from "@/lib/subscriptions/trial";
import type { TrialOffer } from "@/types/trial";

export type WelcomeStep = "intro" | "level";

interface TrialWelcomeDialogProps {
  open: boolean;
  onClose: () => void;
  initialStep: WelcomeStep;
  offers: TrialOffer[];
  days: number;
  firstName: string | null;
  faculty: { slug: string; name: string };
  /** The trial started: the host writes the running popup's key. */
  onStarted: (subscriptionId: string) => void;
}

const POINTS: { icon: typeof Check; text: string }[] = [
  { icon: ListChecks, text: "Toutes les annales de ton année, par cours ou par examen" },
  { icon: CircleCheck, text: "Corrections vérifiées et explications" },
  { icon: Globe, text: "Ton année dans toutes les autres facultés" },
];

const daysText = (days: number) => `${days} jour${days > 1 ? "s" : ""}`;

function Badge() {
  return (
    <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-accent-soft motion-safe:animate-pop-in" aria-hidden="true">
      <LogoMark className="size-10" />
    </span>
  );
}

function SuccessCheck() {
  return (
    <span className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft motion-safe:animate-pop-in" aria-hidden="true">
      <span className="grid size-10 place-items-center rounded-full bg-success text-success-foreground">
        <Check className="size-6" strokeWidth={3} />
      </span>
    </span>
  );
}

type Done = { expiresAt: string; href: string };

/**
 * Welcome popup (T6): "Essayer gratuitement" or "Payer maintenant", then the level choice, then a
 * short success state. Closing (×, "Plus tard", Escape, outside) hides it for this visit.
 */
export function TrialWelcomeDialog(props: TrialWelcomeDialogProps) {
  const { open, onClose, initialStep, offers, days, firstName, faculty, onStarted } = props;
  const router = useRouter();
  const [step, setStep] = useState<WelcomeStep>(initialStep);
  const [levelId, setLevelId] = useState(offers.length === 1 ? offers[0].facultyYearId : "");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [pending, startTransition] = useTransition();

  const start = () =>
    startTransition(async () => {
      setError(null);
      const result = await startTrialAction({ facultySlug: faculty.slug, facultyYearId: levelId });
      if (!result.success) {
        setError(result.error);
        return;
      }
      onStarted(result.data.subscriptionId);
      setDone({ expiresAt: result.data.expiresAt, href: result.data.dashboardHref });
    });

  const goToDashboard = () => {
    if (!done) return;
    onClose();
    router.push(done.href);
    router.refresh();
  };

  // A closing request while the trial is starting waits for the answer
  const close = () => {
    if (!pending) onClose();
  };

  let content: { title: ReactNode; description: ReactNode; top: ReactNode; body: ReactNode };
  if (done) {
    content = {
      top: <SuccessCheck />,
      title: "C'est parti !",
      description: `Ton essai dure ${trialEndText(new Date(done.expiresAt))}.`,
      body: (
        <Button className="h-11" onClick={goToDashboard} autoFocus>
          Aller à mon tableau de bord <ArrowRight />
        </Button>
      ),
    };
  } else if (step === "level") {
    content = {
      top: null,
      title: "Choisis ton année",
      description: `Ton essai de ${daysText(days)} porte sur une seule année.`,
      body: (
        <div className="grid gap-3">
          <TrialLevelStep offers={offers} value={levelId} onChange={setLevelId} disabled={pending} />
          {error && (
            <Alert variant="destructive" role="alert">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <Button className="h-11" onClick={start} disabled={!levelId} loading={pending} autoFocus>
            Commencer mon essai
          </Button>
          {initialStep === "intro" && (
            <Button variant="ghost" className="justify-self-center" onClick={() => setStep("intro")} disabled={pending}>
              <ArrowLeft /> Retour
            </Button>
          )}
        </div>
      ),
    };
  } else {
    content = {
      top: <Badge />,
      title: firstName ? `Bienvenue sur TachyQCM, ${firstName} !` : "Bienvenue sur TachyQCM !",
      description: "Les annales de ta faculté, corrigées et expliquées.",
      body: (
        <div className="grid gap-4">
          <ul className="grid gap-2">
            {POINTS.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-2.5 text-sm text-pretty">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-soft-foreground" aria-hidden="true">
                  <Icon className="size-3.5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <div className="grid gap-1.5">
            <Button className="h-11" onClick={() => setStep("level")} autoFocus>
              <Sparkles /> Essayer gratuitement {daysText(days)}
            </Button>
            <p className="text-center text-xs text-muted-foreground">Sans carte, sans engagement</p>
          </div>
          <Button asChild variant="outline" className="h-11">
            <Link href={`${facultyPath(faculty.slug, "/subscription")}#years`} onClick={onClose}>
              Payer maintenant
            </Link>
          </Button>
          <button
            type="button"
            onClick={onClose}
            className="justify-self-center rounded-sm text-sm text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            Plus tard
          </button>
        </div>
      ),
    };
  }

  return (
    <TrialDialogShell open={open} onClose={close} title={content.title} description={content.description} top={content.top}>
      {content.body}
    </TrialDialogShell>
  );
}
