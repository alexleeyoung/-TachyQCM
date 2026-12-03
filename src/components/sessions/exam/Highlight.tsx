import { highlightSegments } from "@/lib/sessions/exam-filters";

/** `text` with the searched words marked (accent-insensitive). */
export function Highlight({ text, terms }: { text: string; terms: string[] }) {
  if (terms.length === 0) return text;
  return highlightSegments(text, terms).map((segment, i) =>
    segment.match ? (
      <mark key={i} className="rounded-sm bg-primary/15 px-px text-inherit">
        {segment.text}
      </mark>
    ) : (
      segment.text
    ),
  );
}
