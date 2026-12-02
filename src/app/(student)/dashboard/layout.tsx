export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b bg-background px-4 md:px-6">
        <span className="text-lg font-semibold tracking-tight">
          Tachy<span className="text-brand">QCM</span>
        </span>
        <div className="flex items-center gap-2">
          <div className="h-8 w-28 rounded-md border border-dashed" aria-label="Sélecteur d'année" />
          <div className="size-8 rounded-full border border-dashed" aria-label="Menu utilisateur" />
        </div>
      </header>

      <div className="flex flex-1">
        <aside className="hidden w-64 shrink-0 border-r bg-sidebar p-4 text-sidebar-foreground md:block">
          <h2 className="text-sm font-medium text-muted-foreground">Sidebar</h2>
        </aside>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
