// Focused frame of the session player: no sidebar, no bottom nav (one question at a time).
export default function PlayerLayout({ children }: LayoutProps<"/">) {
  return <div className="min-h-svh bg-background">{children}</div>;
}
