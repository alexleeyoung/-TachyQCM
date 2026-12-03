"use client";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDateTime, formatRelative } from "@/lib/format";

interface RelativeTimeProps {
  iso: string;
  /** Server time of the render, so server and client print the same text. */
  now: number;
}

/** "il y a 2 h", with the full date and time in a tooltip. */
export function RelativeTime({ iso, now }: RelativeTimeProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <time dateTime={iso} className="cursor-default underline decoration-dotted underline-offset-4">
          {formatRelative(iso, now)}
        </time>
      </TooltipTrigger>
      <TooltipContent>{formatDateTime(iso)}</TooltipContent>
    </Tooltip>
  );
}
