"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { ShellData } from "@/types/dashboard";

const ShellContext = createContext<ShellData | null>(null);

/** Gives the client shell (sidebar, top bar, bottom nav) the data fetched by the layout. */
export function DashboardShellProvider({ data, children }: { data: ShellData; children: ReactNode }) {
  return <ShellContext.Provider value={data}>{children}</ShellContext.Provider>;
}

export function useShellData(): ShellData {
  const data = useContext(ShellContext);
  if (!data) throw new Error("useShellData must be used inside <DashboardShellProvider>");
  return data;
}
