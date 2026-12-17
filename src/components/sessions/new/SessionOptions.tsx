"use client";

import { BookOpenCheck, Clock, Shuffle, Timer } from "lucide-react";
import { useId } from "react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Timing } from "@/lib/sessions/builder-state";
import { MAX_SESSION_QUESTIONS, formatDuration, questionCap } from "@/lib/sessions/filters";
import { MAX_TIME_LIMIT_MINUTES } from "@/lib/validations/session";
import { cn } from "@/lib/utils";

const QUICK_STOPS = [10, 20, 40];

interface SessionOptionsProps {
  total: number;
  /** null = all questions. */
  limit: number | null;
  effective: number;
  estimate: number;
  timing: Timing;
  timeLimit: number;
  shuffle: boolean;
  onLimit: (limit: number | null) => void;
  onTiming: (timing: Timing) => void;
  onTimeLimit: (minutes: number | null) => void;
  onShuffle: (shuffle: boolean) => void;
}

export function SessionOptions(props: SessionOptionsProps) {
  const { total, limit, effective, estimate, timing, timeLimit, shuffle } = props;
  const ids = { count: useId(), shuffle: useId() };
  const disabled = total === 0;
  const cap = questionCap(total);
  const capped = total > cap;

  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor={ids.count}>Nombre de questions</Label>
          <span className="text-sm text-muted-foreground tabular-nums">
            <span className="font-semibold text-foreground">{effective}</span> / {total}
          </span>
        </div>
        <Slider
          id={ids.count}
          min={Math.min(1, cap)}
          max={Math.max(1, cap)}
          step={1}
          value={[effective]}
          onValueChange={([v]) => props.onLimit(v >= cap ? null : v)}
          disabled={disabled}
          aria-label="Nombre de questions"
          className="py-2 [&_[data-slot=slider-thumb]]:size-5 [&_[data-slot=slider-thumb]]:border-2 [&_[data-slot=slider-thumb]]:border-primary [&_[data-slot=slider-thumb]]:shadow-sm [&_[data-slot=slider-track]]:h-2"
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_STOPS.map((n) => (
            <StopButton key={n} active={limit === n && n < cap} disabled={disabled || n >= cap} onClick={() => props.onLimit(n)}>
              {n}
            </StopButton>
          ))}
          <StopButton active={limit === null && !disabled} disabled={disabled} onClick={() => props.onLimit(null)}>
            {capped ? MAX_SESSION_QUESTIONS : "Tout"}
          </StopButton>
          <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
            <Clock className="size-3.5" aria-hidden="true" />≈ {formatDuration(estimate)}
          </span>
        </div>
        {capped && (
          <p className="text-xs text-muted-foreground">
            {MAX_SESSION_QUESTIONS} questions maximum par session : elles seront tirées au hasard parmi les {total}.
          </p>
        )}
      </div>

      <SessionModeField timing={timing} timeLimit={timeLimit} onTiming={props.onTiming} onTimeLimit={props.onTimeLimit} />

      <div className="flex items-center justify-between gap-3">
        <Label htmlFor={ids.shuffle} className="flex items-center gap-2 font-normal">
          <Shuffle className="size-4 text-muted-foreground" aria-hidden="true" />
          Mélanger les questions
        </Label>
        <Switch id={ids.shuffle} checked={shuffle} onCheckedChange={props.onShuffle} />
      </div>
    </div>
  );
}

interface SessionModeFieldProps {
  timing: Timing;
  timeLimit: number;
  onTiming: (timing: Timing) => void;
  onTimeLimit: (minutes: number | null) => void;
}

/** Entraînement / Examen, and the time limit in exam mode. Shared by both builders. */
export function SessionModeField({ timing, timeLimit, onTiming, onTimeLimit }: SessionModeFieldProps) {
  const timeId = useId();
  return (
    <div className="grid gap-2">
      <p className="text-sm font-medium">Mode</p>
      <ToggleGroup
        type="single"
        value={timing}
        onValueChange={(v) => v && onTiming(v as Timing)}
        spacing={0}
        variant="outline"
        className="grid w-full grid-cols-2"
        aria-label="Mode de la session"
      >
        <ToggleGroupItem value="PRACTICE" className="h-10 data-[state=on]:bg-primary/8 data-[state=on]:text-primary">
          <BookOpenCheck aria-hidden="true" />
          Entraînement
        </ToggleGroupItem>
        <ToggleGroupItem value="EXAM" className="h-10 data-[state=on]:bg-primary/8 data-[state=on]:text-primary">
          <Timer aria-hidden="true" />
          Examen
        </ToggleGroupItem>
      </ToggleGroup>
      <p className="text-xs text-muted-foreground">
        {timing === "PRACTICE"
          ? "La correction s'affiche après chaque réponse."
          : "Chronomètre, correction à la fin, comme le jour de l'examen."}
      </p>
      {timing === "EXAM" && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/50 px-3 py-2">
          <Label htmlFor={timeId} className="font-normal">
            Durée (minutes)
          </Label>
          <Input
            id={timeId}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_TIME_LIMIT_MINUTES}
            value={timeLimit}
            onChange={(e) => {
              const n = Number(e.target.value);
              onTimeLimit(Number.isFinite(n) && n > 0 ? Math.min(Math.round(n), MAX_TIME_LIMIT_MINUTES) : null);
            }}
            className="h-8 w-20 bg-background text-right tabular-nums"
          />
        </div>
      )}
    </div>
  );
}

function StopButton({ active, disabled, onClick, children }: { active: boolean; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "h-7 min-w-10 rounded-full border px-2.5 text-xs font-semibold tabular-nums transition-colors duration-150 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-40",
        active && "border-primary/50 bg-primary/10 text-primary hover:bg-primary/15",
      )}
    >
      {children}
    </button>
  );
}
