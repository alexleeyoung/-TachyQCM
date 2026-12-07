import { formatSegments } from "@/lib/text/format";
import { cn } from "@/lib/utils";

/**
 * A question text as students see it: line breaks kept, `**gras**` and `_italique_`.
 * React renders every segment as text, so typed HTML is shown, never run.
 */
export function FormattedText({ text, className }: { text: string; className?: string }) {
  return (
    <span className={cn("whitespace-pre-line", className)}>
      {formatSegments(text).map((s, i) => {
        if (s.bold && s.italic)
          return (
            <strong key={i} className="font-semibold">
              <em>{s.text}</em>
            </strong>
          );
        if (s.bold)
          return (
            <strong key={i} className="font-semibold">
              {s.text}
            </strong>
          );
        if (s.italic) return <em key={i}>{s.text}</em>;
        return <span key={i}>{s.text}</span>;
      })}
    </span>
  );
}
