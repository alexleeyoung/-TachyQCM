"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { LogoMark } from "@/components/brand/LogoMark";
import { DreamHouse } from "@/components/brand/splash/DreamHouse";
import { RuinHouse } from "@/components/brand/splash/RuinHouse";
import { SplashFrame } from "@/components/brand/splash/SplashFrame";
import { HOUSE_ANGLE, SplashStage } from "@/components/brand/splash/SplashStage";
import { useMediaQuery } from "@/hooks/use-media-query";
import {
  INTRO_FADE_MS,
  INTRO_SEEN_CLASS,
  INTRO_SEEN_KEY,
  INTRO_TEXTS,
  introArrivalDelay,
  introCloseDelay,
} from "@/lib/brand/intro";

const subscribeNothing = () => () => {};
/** Set by IntroScript before the first paint: seen in this tab, or a staff page. */
const hiddenAtLoad = () => document.documentElement.classList.contains(INTRO_SEEN_CLASS);

/**
 * How far the scene is (ms): the clock of the layer's own fade animation, which started when the
 * HTML was painted, like the walk. Not performance.now(): that also counts the wait for the
 * server, so a slow page made the intro close before the cat got home.
 */
function sceneElapsed(): number {
  const layer = document.querySelector(".splash-intro");
  const clock = layer
    ?.getAnimations()
    .find((a) => a instanceof CSSAnimation && a.animationName === "splash-intro-out");
  const time = clock?.currentTime;
  return typeof time === "number" ? time : 0;
}

function IntroHeader() {
  return (
    <div className="mb-2 flex flex-col items-center text-center text-white motion-safe:animate-rise-in">
      <div className="flex items-center gap-3">
        <LogoMark className="size-11 sm:size-14" />
        <span className="text-4xl font-black tracking-tight sm:text-5xl">TachyQCM</span>
      </div>
      <p className="mt-1.5 text-sm text-white/75">{INTRO_TEXTS.tagline}</p>
    </div>
  );
}

/** One play of the intro: timers from the page start, skip, then fade and go. */
function IntroRun({ onDone }: { onDone: () => void }) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [skipped, setSkipped] = useState(false);
  const [arrived, setArrived] = useState(false);
  const [closing, setClosing] = useState(false);
  const skip = useCallback(() => setSkipped(true), []);

  useEffect(() => {
    try {
      sessionStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // Storage blocked: it plays again on the next load, nothing breaks
    }
  }, []);

  useEffect(() => {
    if (arrived) return;
    const id = window.setTimeout(() => setArrived(true), introArrivalDelay(sceneElapsed(), { skipped, reduced }));
    return () => window.clearTimeout(id);
  }, [arrived, skipped, reduced]);

  useEffect(() => {
    if (closing) return;
    const id = window.setTimeout(() => setClosing(true), introCloseDelay(sceneElapsed(), { skipped, reduced }));
    return () => window.clearTimeout(id);
  }, [closing, skipped, reduced]);

  useEffect(() => {
    if (!closing) return;
    const id = window.setTimeout(onDone, INTRO_FADE_MS);
    return () => window.clearTimeout(id);
  }, [closing, onDone]);

  return (
    <SplashFrame
      label="Bienvenue sur TachyQCM"
      texts={{ main: arrived ? INTRO_TEXTS.arrived : INTRO_TEXTS.walking }}
      arrived={arrived}
      still={skipped || reduced}
      closing={closing}
      onSkip={skip}
      header={<IntroHeader />}
      stageClassName="w-[min(88vw,30rem,46dvh)]"
      className="splash-intro"
    >
      <SplashStage>
        <RuinHouse angle={-HOUSE_ANGLE} name={INTRO_TEXTS.failure} />
        <DreamHouse angle={HOUSE_ANGLE} name={INTRO_TEXTS.success} />
      </SplashStage>
    </SplashFrame>
  );
}

/**
 * The intro splash (spec: intro-splash-spec.md), in the root layout right after IntroScript:
 * rendered in the server HTML of every page so nothing flashes before it; hidden by CSS when
 * already seen in this tab or on a staff page, then removed here.
 */
export function IntroSplash() {
  const hidden = useSyncExternalStore(subscribeNothing, hiddenAtLoad, () => false);
  const [done, setDone] = useState(false);
  const finish = useCallback(() => setDone(true), []);
  if (hidden || done) return null;
  return <IntroRun onDone={finish} />;
}
