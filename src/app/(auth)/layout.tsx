import { Logo } from "@/components/layout/Logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="flex min-h-svh flex-col items-center bg-background px-4 py-10 sm:justify-center">
      <div className="flex w-full max-w-sm flex-col items-center gap-6">
        <Logo />
        {children}
      </div>
    </main>
  );
}
