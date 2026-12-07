"use client";

import { Ban, CircleCheck, CircleDashed, CircleX } from "lucide-react";
import { useRef, type MouseEvent, type PointerEvent } from "react";

import { FormattedText } from "@/components/shared/FormattedText";
import { Button } from "@/components/ui/button";
import type { OptionState } from "@/lib/sessions/reveal";
import { cn } from "@/lib/utils";

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;

export type OptionLook = "idle" | "selected" | "eliminated" | OptionState;

interface OptionItemProps {
  label: string;
  text: string;
  look: OptionLook;
  single: boolean;
  editable: boolean;
  textClass: string;
  /** Percentage of students who chose it (after correction, ≥ 20 answers). */
  share: number | null;
  onToggle: () => void;
  onEliminate: () => void;
}

const BOX: Record<OptionLook, string> = {
  idle: "border-border bg-card hover:border-primary/40 hover:bg-muted/40",
  selected: "border-primary/70 bg-primary/6 ring-1 ring-primary/30 dark:bg-primary/12",
  eliminated: "border-dashed border-border bg-muted/30",
  "correct-selected": "border-correct/60 bg-correct/10 ring-1 ring-correct/30",
  "wrong-selected": "border-wrong/60 bg-wrong/8 ring-1 ring-wrong/25",
  missed: "border-2 border-correct/70 bg-card",
  neutral: "border-border bg-card opacity-60",
};

const TILE: Record<OptionLook, string> = {
  idle: "bg-muted text-foreground",
  selected: "bg-primary text-primary-foreground",
  eliminated: "bg-muted text-muted-foreground",
  "correct-selected": "bg-correct text-white dark:text-background",
  "wrong-selected": "bg-wrong text-white dark:text-background",
  missed: "bg-correct/15 text-correct",
  neutral: "bg-muted text-muted-foreground",
};

/** Screen-reader words for the revealed states (color is never the only signal). */
const STATE_TEXT: Partial<Record<OptionLook, string>> = {
  "correct-selected": "Bonne réponse, cochée",
  "wrong-selected": "Mauvaise réponse, cochée",
  missed: "Bonne réponse, non cochée",
  eliminated: "Barrée",
};

function StateIcon({ look }: { look: OptionLook }) {
  if (look === "correct-selected") return <CircleCheck className="size-5 text-correct" aria-hidden="true" />;
  if (look === "wrong-selected") return <CircleX className="size-5 text-wrong" aria-hidden="true" />;
  if (look === "missed") return <CircleDashed className="size-5 text-correct" aria-hidden="true" />;
  return null;
}

/** One option A–E: tap to (un)select, long-press (touch) or right-click / ⊘ (desktop) to cross it out. */
export function OptionItem(props: OptionItemProps) {
  const { label, text, look, single, editable, textClass, share } = props;
  const press = useRef<{ timer: number; x: number; y: number; fired: boolean } | null>(null);
  const pointerType = useRef<string>("mouse");
  const checked = look === "selected" || look === "correct-selected" || look === "wrong-selected";
  const eliminated = look === "eliminated";

  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
  };
  const onPointerDown = (e: PointerEvent) => {
    pointerType.current = e.pointerType;
    if (!editable || e.pointerType !== "touch") return;
    const state = { x: e.clientX, y: e.clientY, fired: false, timer: 0 };
    state.timer = window.setTimeout(() => {
      state.fired = true;
      props.onEliminate();
      navigator.vibrate?.(15);
    }, LONG_PRESS_MS);
    press.current = state;
  };
  const onPointerMove = (e: PointerEvent) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_TOLERANCE_PX) cancelPress();
  };
  const onClick = () => {
    const fired = press.current?.fired;
    press.current = null;
    if (fired || !editable) return;
    props.onToggle();
  };
  const onContextMenu = (e: MouseEvent) => {
    if (!editable) return;
    e.preventDefault(); // also hides the long-press menu on Android
    if (pointerType.current === "mouse") props.onEliminate();
  };

  return (
    <div className="flex items-stretch gap-1.5">
      <button
        type="button"
        data-option
        role={single ? "radio" : "checkbox"}
        aria-checked={checked}
        aria-disabled={!editable || eliminated || undefined}
        onClick={onClick}
        onContextMenu={onContextMenu}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={cancelPress}
        onPointerCancel={cancelPress}
        onPointerLeave={cancelPress}
        className={cn(
          "group/option flex min-h-14 w-full touch-manipulation items-start gap-3 rounded-xl border px-3 py-3 text-left transition-[background-color,border-color,box-shadow,opacity] duration-200 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/50 motion-reduce:transition-none",
          BOX[look],
          !editable && "cursor-default",
        )}
      >
        <span
          className={cn(
            "flex size-8 shrink-0 items-center justify-center text-sm font-semibold transition-colors duration-200 motion-reduce:transition-none",
            single ? "rounded-full" : "rounded-lg",
            TILE[look],
          )}
          aria-hidden="true"
        >
          {label}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1.5 pt-1">
          <FormattedText text={text} className={cn("leading-snug text-pretty", textClass, eliminated && "text-muted-foreground line-through")} />
          {look === "missed" && <span className="text-xs font-semibold text-correct">Bonne réponse</span>}
          {share !== null && <ShareBar share={share} look={look} />}
        </span>
        {STATE_TEXT[look] && <span className="sr-only">{STATE_TEXT[look]}</span>}
        <span className="flex shrink-0 pt-1.5">
          <StateIcon look={look} />
        </span>
      </button>
      {editable && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-pressed={eliminated}
          aria-label={eliminated ? `Ne plus barrer l'option ${label}` : `Barrer l'option ${label}`}
          onClick={props.onEliminate}
          className={cn(
            "hidden h-auto w-9 self-stretch rounded-xl text-muted-foreground md:flex",
            eliminated && "bg-muted text-foreground",
          )}
        >
          <Ban />
        </Button>
      )}
    </div>
  );
}

/** "68 % ont choisi cette option", as an SVG bar (no inline styles). */
function ShareBar({ share, look }: { share: number; look: OptionLook }) {
  const fill = look === "missed" || look === "correct-selected" ? "fill-correct/70" : look === "wrong-selected" ? "fill-wrong/60" : "fill-muted-foreground/40";
  return (
    <span className="flex items-center gap-2 text-xs text-muted-foreground">
      <svg viewBox="0 0 100 4" preserveAspectRatio="none" className="h-1 w-24 shrink-0 overflow-hidden rounded-full" aria-hidden="true">
        <rect width="100" height="4" className="fill-muted" />
        <rect width={share} height="4" className={fill} />
      </svg>
      <span className="tabular-nums">{share} % ont choisi cette option</span>
    </span>
  );
}
