import { changedRows, diffObjects, formatAuditValue, isLongText, wordDiff, type DiffRow } from "@/lib/admin/audit-diff";
import { cn } from "@/lib/utils";
import type { AuditNames } from "@/types/admin-audit";

interface AuditDiffProps {
  before: unknown;
  after: unknown;
  names: AuditNames;
  /** Unchanged fields too ("Afficher tout"). */
  showAll: boolean;
}

const REMOVED = "bg-red-500/10 text-red-900 dark:text-red-200";
const ADDED = "bg-emerald-500/10 text-emerald-900 dark:text-emerald-200";

/** Before / after, field by field: removed in red, added in green, long texts word by word. */
export function AuditDiff({ before, after, names, showAll }: AuditDiffProps) {
  const all = diffObjects(before, after);
  const rows = showAll ? all : changedRows(all);
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{all.length === 0 ? "Aucun détail enregistré pour cette entrée." : "Aucun champ modifié."}</p>;
  }
  return (
    <dl className="grid gap-3">
      {rows.map((row) => (
        <div key={row.key} className="grid gap-1.5 rounded-lg border p-3">
          <dt className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            {row.label}
            {row.status === "same" && <span className="font-normal">· inchangé</span>}
          </dt>
          <dd className="min-w-0">
            <DiffValue row={row} names={names} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function DiffValue({ row, names }: { row: DiffRow; names: AuditNames }) {
  const before = formatAuditValue(row.key, row.before, names);
  const after = formatAuditValue(row.key, row.after, names);

  if (row.status === "same") return <Text>{after}</Text>;
  if (row.status === "added") return <Text className={ADDED} sr="Ajouté : ">{after}</Text>;
  if (row.status === "removed") return <Text className={cn(REMOVED, "line-through decoration-red-500/50")} sr="Retiré : ">{before}</Text>;

  if (isLongText(before, after)) {
    return (
      <p className="text-sm break-words whitespace-pre-wrap">
        {wordDiff(before, after).map((part, i) =>
          part.kind === "same" ? (
            <span key={i}>{part.text}</span>
          ) : part.kind === "removed" ? (
            <del key={i} className={cn(REMOVED, "rounded-sm decoration-red-500/60")}>
              {part.text}
            </del>
          ) : (
            <ins key={i} className={cn(ADDED, "rounded-sm no-underline")}>
              {part.text}
            </ins>
          ),
        )}
      </p>
    );
  }

  return (
    <div className="grid gap-1.5 sm:grid-cols-2">
      <Text className={REMOVED} sr="Avant : ">
        {before}
      </Text>
      <Text className={ADDED} sr="Après : ">
        {after}
      </Text>
    </div>
  );
}

function Text({ children, className, sr }: { children: string; className?: string; sr?: string }) {
  return (
    <p className={cn("rounded-md px-2 py-1 text-sm break-words whitespace-pre-wrap", className)}>
      {sr && <span className="sr-only">{sr}</span>}
      {children}
    </p>
  );
}
