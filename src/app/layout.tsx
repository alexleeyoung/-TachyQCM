import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { IntroScript } from "@/components/brand/intro/IntroScript";
import { IntroSplash } from "@/components/brand/intro/IntroSplash";
import { FacultyTravelProvider } from "@/components/faculty/travel/FacultyTravelProvider";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-sans" });

export const metadata: Metadata = {
  title: "TachyQCM",
  description: "QCM des examens de médecine en Algérie",
};

// "cover" lets the bottom navigation use the iOS safe-area insets.
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="fr" className={cn("font-sans", geist.variable)} suppressHydrationWarning>
      <body>
        <IntroScript />
        <IntroSplash />
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} themes={["light", "dark"]} disableTransitionOnChange>
          <TooltipProvider>
            <FacultyTravelProvider>{children}</FacultyTravelProvider>
          </TooltipProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  );
}
