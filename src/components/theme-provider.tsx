"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

// next-themes renders an inline <script> that sets the theme class before the first paint.
// React 19 warns when a client render meets an executable script. The server HTML keeps a
// normal script (it runs before hydration); on the client the same element gets a
// non-executable type, so React doesn't warn. next-themes marks it suppressHydrationWarning.
const scriptProps =
  typeof window === "undefined" ? undefined : ({ type: "application/json" } as const);

export function ThemeProvider(props: ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props} scriptProps={scriptProps} />;
}
