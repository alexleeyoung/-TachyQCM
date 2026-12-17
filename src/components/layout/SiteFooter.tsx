import { Heart } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";

import { LogoMark } from "@/components/brand/LogoMark";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { visibleSocialLinks, type SocialLink } from "@/lib/constants/social";
import { PICKER_PATH } from "@/lib/faculty/paths";
import { cn } from "@/lib/utils";

/**
 * Slim transparent footer: "TachyQCM by OFOG", social accounts, tagline.
 * `className` sizes the inner container (inside a padded page, e.g. the dashboard: "max-w-none px-0").
 */
export function SiteFooter({ className }: { className?: string }) {
  const links = visibleSocialLinks();
  return (
    <footer className="mt-auto w-full">
      <div className={cn("mx-auto w-full max-w-5xl px-4 md:px-8", className)}>
        <div aria-hidden="true" className="h-px bg-linear-to-r from-transparent via-border to-transparent" />
        <div className="flex flex-col items-center gap-4 py-6 md:flex-row md:justify-between">
          <Link
            href={PICKER_PATH}
            className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LogoMark className="size-7 shrink-0" />
            <span className="text-sm font-semibold tracking-tight">
              Tachy<span className="text-brand">QCM</span>
              <span className="font-normal text-muted-foreground"> by </span>
              <abbr title="One Family One Goal" className="font-bold tracking-wide no-underline">
                OFOG
              </abbr>
            </span>
          </Link>
          {links.length > 0 && (
            <nav aria-label="Réseaux sociaux">
              <ul className="flex items-center gap-1">
                {links.map((link) => (
                  <li key={link.network}>
                    <SocialButton link={link} />
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
        <div className="flex flex-col items-center gap-1 pb-6 text-xs text-muted-foreground md:flex-row md:justify-between">
          <p className="flex items-center gap-1">
            Fait par des étudiants, pour des étudiants, avec
            <Heart aria-label="amour" role="img" className="size-3.5 fill-danger text-danger" />
          </p>
          <Copyright />
        </div>
      </div>
    </footer>
  );
}

/** The year is read inside a cache (Cache Components refuses `new Date()` in the static shell). */
async function Copyright() {
  "use cache";
  cacheLife("days");
  return <p>© {new Date().getFullYear()} TachyQCM · OFOG</p>;
}

function SocialButton({ link }: { link: SocialLink }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <a
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`TachyQCM sur ${link.label}`}
          className={`flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-200 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:size-9 ${link.hoverClass}`}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[1.125rem] fill-current">
            <path d={link.path} />
          </svg>
        </a>
      </TooltipTrigger>
      <TooltipContent>{link.label}</TooltipContent>
    </Tooltip>
  );
}
