"use client";

import { CalendarDays, ChevronDown, Repeat, Sparkle } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  periodLabel,
  pickLatestYear,
  pickNeverDone,
  pickSamePeriod,
  type ExamPeriod,
  type ExamView,
} from "@/lib/sessions/exams";
import { MAX_SESSION_EXAMS } from "@/lib/validations/session";

interface ExamQuickPicksProps {
  exams: ExamView[];
  /** Module chips chosen on the page (none = every module). */
  moduleIds: string[];
  /** Periods present in the catalog. */
  periods: ExamPeriod[];
  progressReady: boolean;
  /** Replaces the tray with these exams; `label` names the pick in the toast. */
  onPick: (examIds: string[], label: string) => void;
}

/** One tap fills "Mes examens"; the student can still edit it before starting. */
export function ExamQuickPicks({ exams, moduleIds, periods, progressReady, onPick }: ExamQuickPicksProps) {
  const latest = () => onPick(pickLatestYear(exams, moduleIds, MAX_SESSION_EXAMS), "Dernière année complète");
  const neverDone = () => {
    const statuses = new Map(exams.map((e) => [e.id, e.mine?.status]));
    onPick(pickNeverDone(exams, (id) => statuses.get(id), moduleIds), "Examens jamais faits");
  };
  const samePeriod = (period: ExamPeriod) =>
    onPick(pickSamePeriod(exams, period, moduleIds, MAX_SESSION_EXAMS), `Toutes les ${periodLabel(period)}`);

  return (
    <section aria-label="Choix rapides" className="flex gap-2 overflow-x-auto pb-1 motion-safe:animate-rise-in">
      <QuickPick icon={<CalendarDays className="text-qcm" />} onClick={latest}>
        Dernière année complète
      </QuickPick>
      <QuickPick icon={<Sparkle className="text-correct" />} onClick={neverDone} disabled={!progressReady}>
        Examens jamais faits
      </QuickPick>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className="h-9 shrink-0 rounded-full bg-card">
            <Repeat className="text-qcs" aria-hidden="true" />
            Mêmes périodes
            <ChevronDown className="text-muted-foreground" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Toutes les années d&apos;une période</DropdownMenuLabel>
          {periods.map((period) => (
            <DropdownMenuItem key={period} onSelect={() => samePeriod(period)}>
              Toutes les {periodLabel(period)}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </section>
  );
}

interface QuickPickProps {
  icon: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}

function QuickPick({ icon, onClick, disabled, children }: QuickPickProps) {
  return (
    <Button variant="outline" className="h-9 shrink-0 rounded-full bg-card" onClick={onClick} disabled={disabled}>
      <span aria-hidden="true" className="contents">
        {icon}
      </span>
      {children}
    </Button>
  );
}
