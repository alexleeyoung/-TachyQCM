import { Card } from "@/components/ui/card";

interface ChartCardProps {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  /** The chart's numbers for screen readers (a hidden table). */
  table?: { caption: string; columns: [string, string]; rows: [string, string][] };
  children: React.ReactNode;
  /** Heading level of the title (h3 inside the admin blocks, h2 for a page section). */
  heading?: "h2" | "h3";
}

/** A chart block: title, one-line subtitle, the chart, and its data as a hidden table. */
export function ChartCard({ title, subtitle, action, table, children, heading: Heading = "h3" }: ChartCardProps) {
  return (
    <Card className="min-w-0 gap-3 px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="grid gap-0.5">
          <Heading className="font-semibold">{title}</Heading>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
      {/* sr-only on a div: a table ignores the 1px height and kept its full height, which
          stretched the page below the card */}
      {table && (
        <div className="sr-only">
          <table>
            <caption>{table.caption}</caption>
            <thead>
              <tr>
                <th scope="col">{table.columns[0]}</th>
                <th scope="col">{table.columns[1]}</th>
              </tr>
            </thead>
            <tbody>
              {table.rows.map(([a, b]) => (
                <tr key={a}>
                  <th scope="row">{a}</th>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
