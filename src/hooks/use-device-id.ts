"use client";

import { useSyncExternalStore } from "react";

import { DEVICE_COOKIE, isValidDeviceId } from "@/lib/auth/devices";

const STORAGE_KEY = "tq_device";
const ONE_YEAR_S = 60 * 60 * 24 * 365;

let cached: string | null = null;

/**
 * This browser's random device id: kept in localStorage and mirrored in the tq_device
 * cookie, so both the credentials form (hidden field) and the Google redirect flow (cookie) send it.
 */
function ensureDeviceId(): string {
  if (cached) return cached;
  try {
    let id = localStorage.getItem(STORAGE_KEY);
    if (!isValidDeviceId(id)) {
      id = crypto.randomUUID();
      localStorage.setItem(STORAGE_KEY, id);
    }
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${DEVICE_COOKIE}=${id}; path=/; max-age=${ONE_YEAR_S}; samesite=lax${secure}`;
    cached = id;
    return id;
  } catch {
    // Private mode or blocked storage: the server falls back to the cookie or a new id
    return "";
  }
}

const subscribe = () => () => {};

export function useDeviceId(): string {
  return useSyncExternalStore(subscribe, ensureDeviceId, () => "");
}
