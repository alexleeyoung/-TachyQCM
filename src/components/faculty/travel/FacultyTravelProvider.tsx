"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { FacultyTravelSplash } from "@/components/faculty/travel/FacultyTravelSplash";
import { useMediaQuery } from "@/hooks/use-media-query";
import { arrivedAt } from "@/lib/faculty/paths";
import { FADE_MS, arrivalDelay, closeDelay, type Travel } from "@/lib/faculty/travel";

interface Trip {
  travel: Travel;
  startedAt: number;
}

interface FacultyTravelValue {
  /** Plays the splash while the link navigates to the other faculty (one at a time). */
  start: (travel: Travel) => void;
}

const FacultyTravelContext = createContext<FacultyTravelValue>({ start: () => {} });

export function useFacultyTravel(): FacultyTravelValue {
  return useContext(FacultyTravelContext);
}

/**
 * One trip: watches the address and the clock, closes the splash (decision J2). Rendered only
 * after a click, so the root layout never reads the pathname while prerendering.
 */
function TravelRun({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const pathname = usePathname();
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const [skipped, setSkipped] = useState(false);
  const [homeReached, setHomeReached] = useState(false);
  const [closing, setClosing] = useState(false);
  const arrived = arrivedAt(pathname, trip.travel.to.slug);
  const skip = useCallback(() => setSkipped(true), []);
  // Counted from the first paint of the splash, not the click: while the next page renders the
  // splash may appear late, and the cat must still finish its walk before it closes.
  const shownAt = useRef<number | null>(null);
  const elapsed = () => {
    shownAt.current ??= Date.now();
    return Date.now() - shownAt.current;
  };

  // The cat gets home (door lit, "Bienvenue à …")
  useEffect(() => {
    if (homeReached) return;
    const id = window.setTimeout(() => setHomeReached(true), arrivalDelay(elapsed(), { skipped, reduced }));
    return () => window.clearTimeout(id);
  }, [homeReached, skipped, reduced]);

  // Closes once the new page is there and the walk is done, or after the hard limit
  useEffect(() => {
    if (closing) return;
    const id = window.setTimeout(() => setClosing(true), closeDelay(elapsed(), { arrived, skipped, reduced }));
    return () => window.clearTimeout(id);
  }, [closing, arrived, skipped, reduced]);

  useEffect(() => {
    if (!closing) return;
    const id = window.setTimeout(onDone, FADE_MS);
    return () => window.clearTimeout(id);
  }, [closing, onDone]);

  return (
    <FacultyTravelSplash
      travel={trip.travel}
      arrived={homeReached}
      still={skipped || reduced}
      closing={closing}
      onSkip={skip}
    />
  );
}

/**
 * Lives in the root layout, above the `[faculty]` segment that remounts when the faculty
 * changes, so the splash stays on screen until the new faculty's page is there.
 */
export function FacultyTravelProvider({ children }: { children: ReactNode }) {
  const [trip, setTrip] = useState<Trip | null>(null);

  const start = useCallback((travel: Travel) => {
    const startedAt = Date.now();
    setTrip((current) => current ?? { travel, startedAt });
  }, []);
  const done = useCallback(() => setTrip(null), []);
  const value = useMemo(() => ({ start }), [start]);

  return (
    <FacultyTravelContext.Provider value={value}>
      {children}
      {trip && <TravelRun key={trip.startedAt} trip={trip} onDone={done} />}
    </FacultyTravelContext.Provider>
  );
}
