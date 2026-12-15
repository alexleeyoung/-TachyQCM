// Pages with unsaved changes (e.g. /settings/profile) stop link clicks that would leave them and
// ask first. This decides which clicks leave the page.

export interface LinkClick {
  href: string | null;
  target: string | null;
  download: boolean;
  /** Mouse button (0 = main). */
  button: number;
  /** Ctrl, ⌘, Shift or Alt held: the browser opens another tab or window. */
  modified: boolean;
}

/** Where the click takes the student away from this page, or null (same page, new tab, mailto…). */
export function leavingTo(click: LinkClick, current: URL): URL | null {
  if (!click.href || click.button !== 0 || click.modified || click.download) return null;
  if (click.target && click.target !== "_self") return null;
  let url: URL;
  try {
    url = new URL(click.href, current);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  const samePage = url.origin === current.origin && url.pathname === current.pathname && url.search === current.search;
  return samePage ? null : url;
}
