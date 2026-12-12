"use client";

import { useCallback, useState } from "react";

import { profileCardAction } from "@/actions/profile";
import type { ProfileCard } from "@/types/profile";

export type CardLoad = { status: "idle" | "loading" } | { status: "error"; error: string } | { status: "ready"; card: ProfileCard };

/** Cards already loaded on this page (one small request per person, not per click). */
const loaded = new Map<string, ProfileCard>();

export function useProfileCard(facultySlug: string, handle: string) {
  const key = `${facultySlug}:${handle}`;
  const [load, setLoad] = useState<CardLoad>(() => {
    const card = loaded.get(key);
    return card ? { status: "ready", card } : { status: "idle" };
  });

  const fetchCard = useCallback(async () => {
    const cached = loaded.get(key);
    if (cached) return setLoad({ status: "ready", card: cached });
    setLoad({ status: "loading" });
    const result = await profileCardAction({ faculty: facultySlug, handle });
    if (!result.success) return setLoad({ status: "error", error: result.error });
    loaded.set(key, result.data);
    setLoad({ status: "ready", card: result.data });
  }, [facultySlug, handle, key]);

  return { load, fetchCard };
}
