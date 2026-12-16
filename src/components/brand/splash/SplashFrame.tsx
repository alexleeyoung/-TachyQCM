"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { SplashSky } from "@/components/brand/splash/SplashSky";
import { cn } from "@/lib/utils";

export interface SplashTexts {
  /** Big line, changes when the cat arrives (pops in again). */
  main: string;
  /** Second line under it, or nothing. */
  detail?: string | null;
}

interface SplashFrameProps {
  /** Accessible name of the dialog. */
  label: string;
  texts: SplashTexts;
  /** True once the cat is home: re-plays the pop of the main line. */
  arrived: boolean;
  /** Skipped or reduced motion: still scene, the cat at the destination door. */
  still: boolean;
  closing: boolean;
  onSkip: () => void;
  /** Above the planet (e.g. the logo and name). */
  header?: ReactNode;
  /** Width of the planet; the default fits a screen without a header. */
  stageClassName?: string;
  className?: string;
  /** The SplashStage with its houses. */
  children: ReactNode;
}

/**
 * Splash kit: the full-screen layer every splash uses: night sky, optional header, the planet
 * stage, the text under it and "Touche l'écran pour passer". Takes focus, locks the page scroll,
 * gives both back when it goes; click, tap or Escape skips.
 */
export function SplashFrame({
  label,
  texts,
  arrived,
  still,
  closing,
  onSkip,
  header,
  stageClassName = "w-[min(92vw,34rem,58dvh)]",
  className,
  children,
}: SplashFrameProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialogRef.current?.focus();
    document.documentElement.classList.add("overflow-hidden");
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("overflow-hidden");
      if (previous?.isConnected) previous.focus();
    };
  }, [onSkip]);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      tabIndex={-1}
      onClick={onSkip}
      data-static={still ? "true" : undefined}
      className={cn(
        "splash-scene fixed inset-0 z-100 cursor-pointer overflow-hidden outline-none transition-opacity duration-200",
        closing ? "opacity-0" : "opacity-100",
        className,
      )}
    >
      <SplashSky />
      <div className="relative flex size-full flex-col items-center justify-center px-4 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {header}
        <div className={cn(stageClassName, "motion-safe:animate-rise-in")}>{children}</div>
        <div className="mt-6 text-center text-white" aria-live="polite">
          <p key={arrived ? "arrived" : "walking"} className="text-2xl font-bold motion-safe:animate-pop-in">
            {texts.main}
          </p>
          {texts.detail && <p className="mt-1.5 text-sm text-white/75">{texts.detail}</p>}
          <p className="mt-6 text-xs text-white/55">Touche l&apos;écran pour passer</p>
        </div>
      </div>
    </div>
  );
}
