"use client";

import { introHeadScript } from "@/lib/brand/intro";

// Runs while the HTML is parsed, before the intro below it is painted (decision I4). React 19
// warns when a client render meets an executable script: the server HTML keeps a normal script,
// the browser render gets a non-executable type (same as the next-themes script).
const scriptType = typeof window === "undefined" ? undefined : "application/json";

export function IntroScript() {
  return <script type={scriptType} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: introHeadScript() }} />;
}
