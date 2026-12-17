"use client";

/** Attribute on popups that must never be covered by another automatic popup. */
export const BLOCKING_DIALOG_ATTR = "data-blocking-dialog";

const visible = (selector: string) => [...document.querySelectorAll(selector)].some((el) => el.getClientRects().length > 0);

/**
 * Something already holds the screen: a splash (intro or faculty travel), the "Tu as été
 * déconnecté" dialog, the payment success popup or a trial popup. Automatic popups wait for it.
 */
export function overlayOnScreen(): boolean {
  return visible(".splash-scene") || visible(`[${BLOCKING_DIALOG_ATTR}]`);
}

/** How often a waiting popup checks again. */
export const OVERLAY_WAIT_MS = 400;
