"use client";

import { AlertTriangle, CircleCheck, CircleX, Pencil, Plus, Undo2, X } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { COLUMN_LABELS, OPTION_COLUMNS, type ColumnKey } from "@/lib/admin/import/columns";
import { hasError, parseLetters, type CheckedRow, type RowIssue } from "@/lib/admin/import/validate";
import { cn } from "@/lib/utils";

interface PreviewRowProps {
  row: CheckedRow;
  pending: boolean;
  onEdit: () => void;
  onToggleExclude: () => void;
  /** Absent: the course can't be created here (sub admins), "Demande-le à un admin". */
  onCreateCourse?: (name: string) => void;
  /** The row editor, shown under the row when open. */
  editor?: React.ReactNode;
}

function levelOf(issues: readonly RowIssue[], column: ColumnKey): "error" | "warning" | null {
  const mine = issues.filter((i) => i.column === column);
  if (mine.some((i) => i.level === "error")) return "error";
  return mine.length > 0 ? "warning" : null;
}

/** A cell's text, underlined red or orange when it has an issue. */
function Cell({ row, column, children, className }: { row: CheckedRow; column: ColumnKey; children: React.ReactNode; className?: string }) {
  const level = row.excluded ? null : levelOf(row.issues, column);
  return (
    <span
      className={cn(
        className,
        level === "error" && "rounded-sm bg-destructive/10 px-0.5 text-destructive underline decoration-wavy decoration-destructive/70",
        level === "warning" && "rounded-sm bg-amber-500/10 px-0.5 underline decoration-amber-500 decoration-dotted",
      )}
    >
      {children}
    </span>
  );
}

function StatusIcon({ row }: { row: CheckedRow }) {
  if (row.excluded) return <X className="size-4 text-muted-foreground" aria-label="Exclue" />;
  if (hasError(row)) return <CircleX className="size-4 text-destructive" aria-label="Erreur" />;
  if (row.issues.length > 0) return <AlertTriangle className="size-4 text-amber-600" aria-label="Avertissement" />;
  return <CircleCheck className="size-4 text-emerald-600" aria-label="Valide" />;
}

const empty = <span className="italic text-muted-foreground">vide</span>;

/** One row of the file as it will be saved, with its errors (red) and warnings (orange). */
export function PreviewRow({ row, pending, onEdit, onToggleExclude, onCreateCourse, editor }: PreviewRowProps) {
  const { cells } = row;
  const correct = new Set(parseLetters(cells.reponses) ?? []);
  const isQroc = cells.type.trim().toUpperCase() === "QROC";
  const options = OPTION_COLUMNS.filter((c) => cells[c] !== "");
  const error = !row.excluded && hasError(row);

  return (
    <li
      className={cn(
        "grid gap-2 border-l-4 px-3 py-3 sm:px-4",
        row.excluded ? "border-l-transparent bg-muted/30 opacity-60" : error ? "border-l-destructive" : row.issues.length > 0 ? "border-l-amber-500" : "border-l-emerald-500/60",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <StatusIcon row={row} />
        <span className="font-mono text-xs tabular-nums text-muted-foreground">L{row.line}</span>
        <Cell row={row} column="type">
          <Badge variant="secondary">{cells.type || "type ?"}</Badge>
        </Cell>
        <Cell row={row} column="cours" className="min-w-0 truncate font-medium">
          {cells.cours || empty}
        </Cell>
        {(cells.cas || row.caseNumber !== null) && (
          <Cell row={row} column="cas">
            <Badge variant="outline" className="border-pink-500/40 text-pink-700 dark:text-pink-300">
              Cas {cells.cas}
            </Badge>
          </Cell>
        )}
        <div className="ml-auto flex items-center gap-1">
          {!row.excluded && (
            <Button variant="ghost" size="sm" className="h-7" onClick={onEdit} disabled={pending}>
              <Pencil /> Corriger
            </Button>
          )}
          <Button variant="ghost" size="sm" className="h-7" onClick={onToggleExclude} disabled={pending}>
            {row.excluded ? (
              <>
                <Undo2 /> Réintégrer
              </>
            ) : (
              <>
                <X /> Exclure
              </>
            )}
          </Button>
        </div>
      </div>

      {cells.enonce_cas && (
        <p className="line-clamp-2 rounded-md bg-pink-500/5 px-2 py-1 text-xs">
          <span className="font-medium">Énoncé du cas : </span>
          <Cell row={row} column="enonce_cas">
            {cells.enonce_cas}
          </Cell>
        </p>
      )}
      <p className="line-clamp-3 text-sm whitespace-pre-line">
        <Cell row={row} column="enonce">{cells.enonce || empty}</Cell>
      </p>

      {isQroc ? (
        <p className="text-xs">
          <span className="text-muted-foreground">Réponse modèle : </span>
          <Cell row={row} column="reponse_modele">
            {cells.reponse_modele || empty}
          </Cell>
        </p>
      ) : (
        <ul className="grid gap-0.5 text-xs sm:grid-cols-2">
          {(options.length > 0 ? OPTION_COLUMNS.slice(0, OPTION_COLUMNS.indexOf(options[options.length - 1]) + 1) : []).map((c) => (
            <li key={c} className={cn("flex gap-1.5", correct.has(c) && "font-medium text-emerald-700 dark:text-emerald-400")}>
              <span className="w-4 shrink-0 font-semibold">{c}.</span>
              <Cell row={row} column={c} className="line-clamp-2">
                {cells[c] || empty}
              </Cell>
            </li>
          ))}
          <li className="sm:col-span-2">
            <span className="text-muted-foreground">Réponses : </span>
            <Cell row={row} column="reponses" className="font-mono">
              {cells.reponses || empty}
            </Cell>
          </li>
        </ul>
      )}
      {cells.explication && (
        <p className="line-clamp-1 text-xs text-muted-foreground">
          Explication : <Cell row={row} column="explication">{cells.explication}</Cell>
        </p>
      )}

      {!row.excluded && row.issues.length > 0 && (
        <ul className="grid gap-1 text-xs">
          {row.issues.map((issue, i) => (
            <li key={i} className={cn("flex flex-wrap items-center gap-x-2", issue.level === "error" ? "text-destructive" : "text-amber-700 dark:text-amber-400")}>
              <span>
                {issue.column && <span className="font-medium">{COLUMN_LABELS[issue.column]} : </span>}
                {issue.message}
              </span>
              {issue.unknownCourse &&
                (onCreateCourse ? (
                  <Button variant="outline" size="sm" className="h-6 px-2 text-xs" disabled={pending} onClick={() => onCreateCourse(issue.unknownCourse!)}>
                    <Plus /> Créer le cours
                  </Button>
                ) : (
                  <span className="text-muted-foreground">Demande-le à un admin.</span>
                ))}
            </li>
          ))}
        </ul>
      )}
      {editor}
    </li>
  );
}
