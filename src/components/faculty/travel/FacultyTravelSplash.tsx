"use client";

import { useEffect, useRef } from "react";

import { TravelScene } from "@/components/faculty/travel/TravelScene";
import { TravelSky } from "@/components/faculty/travel/TravelSky";
import { travelTexts, type Travel } from "@/lib/faculty/travel";
import { cn } from "@/lib/utils";

interface FacultyTravelSplashProps {
  travel: Travel;
  /** The cat is home: door lit, "Bienvenue à …". */
  arrived: boolean;
  /** Skipped or reduced motion: still scene at the destination door. */
  still: boolean;
  closing: boolean;
  onSkip: () => void;
}

/**
 * Full-screen night sky above every page while the next faculty loads (decision J2): stars and
 * moon, the planet with the two houses and the cat, the text under it. Click, tap or Escape
 * skips (decision J3).
 */
export function FacultyTravelSplash({ travel, arrived, still, closing, onSkip }: FacultyTravelSplashProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const texts = travelTexts(travel);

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
      aria-label="Changement de faculté"
      tabIndex={-1}
      onClick={onSkip}
      data-static={still ? "true" : undefined}
      className={cn(
        "travel-scene fixed inset-0 z-100 cursor-pointer overflow-hidden outline-none transition-opacity duration-200",
        closing ? "opacity-0" : "opacity-100",
      )}
    >
      <TravelSky />
      <div className="relative flex size-full flex-col items-center justify-center px-4 pt-10 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <div className="w-[min(92vw,34rem,58dvh)] motion-safe:animate-rise-in">
          <TravelScene from={travel.from} to={travel.to} />
        </div>
        <div className="mt-6 text-center text-white" aria-live="polite">
          <p key={arrived ? "arrived" : "walking"} className="text-2xl font-bold motion-safe:animate-pop-in">
            {arrived ? texts.arrived : texts.walking}
          </p>
          {texts.detail && <p className="mt-1.5 text-sm text-white/75">{texts.detail}</p>}
          <p className="mt-6 text-xs text-white/55">Touche l&apos;écran pour passer</p>
        </div>
      </div>
    </div>
  );
}
