import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TYPE_FILTER_META } from "@/lib/constants/question-types";
import { TYPE_PRIORITY, type TypeCounts } from "@/lib/question-types";
import { cn } from "@/lib/utils";

/** One small colored icon per question type present in the session, with "QCM · 14" tooltips. */
export function SessionTypeIcons({ counts, muted }: { counts: TypeCounts; muted?: boolean }) {
  const present = TYPE_PRIORITY.filter((kind) => (counts[kind] ?? 0) > 0);
  if (present.length === 0) return null;

  return (
    <ul className="flex shrink-0 items-center gap-1" aria-label="Types de questions">
      {present.map((kind) => {
        const meta = TYPE_FILTER_META[kind];
        const label = `${meta.label} · ${counts[kind]}`;
        return (
          <li key={kind}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span
                  tabIndex={0}
                  className={cn(
                    "flex size-5 items-center justify-center rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    muted ? "text-muted-foreground" : meta.text,
                  )}
                  aria-label={label}
                >
                  <meta.icon className="size-3.5" aria-hidden="true" />
                </span>
              </TooltipTrigger>
              <TooltipContent>{label}</TooltipContent>
            </Tooltip>
          </li>
        );
      })}
    </ul>
  );
}
