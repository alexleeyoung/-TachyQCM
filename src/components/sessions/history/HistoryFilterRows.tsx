"use client";

import { useState, type ReactNode } from "react";

import { FacetChip } from "@/components/sessions/exam/FacetChip";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  HISTORY_COMBOS_SHOWN,
  HISTORY_MIXES,
  HISTORY_STATUSES,
  STATUS_FILTER_LABELS,
  mixLabels,
} from "@/lib/sessions/history";
import type { HistoryFacets, HistoryMode, HistoryModuleRef, HistoryState } from "@/types/session-history";

export interface HistoryFilterRowsProps {
  mode: HistoryMode;
  state: HistoryState;
  facets: HistoryFacets;
  modules: HistoryModuleRef[];
  onChange: (patch: Partial<HistoryState>) => void;
}

function toggle<T>(values: T[], value: T): T[] {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

/** Modules, composition (+ combinations of the mixed QCM sessions) and status chips. */
export function HistoryFilterRows({ mode, state, facets, modules, onChange }: HistoryFilterRowsProps) {
  const [allCombos, setAllCombos] = useState(false);
  const labels = mixLabels(mode);
  const showCombos = mode === "qcm" && (state.mix === "mixed" || state.combos.length > 0) && facets.combos.length > 0;
  // Selected combinations always show, even past the first 8
  const combos = allCombos
    ? facets.combos
    : facets.combos.filter((c, i) => i < HISTORY_COMBOS_SHOWN || state.combos.includes(c.key));
  const hidden = facets.combos.length - combos.length;

  return (
    <div className="grid gap-3">
      {modules.length > 1 && (
        <Row label="Modules">
          {modules.map((m) => (
            <FacetChip
              key={m.id}
              unit="sessions"
              pressed={state.moduleIds.includes(m.id)}
              count={facets.byModule[m.id] ?? 0}
              onClick={() => onChange({ moduleIds: toggle(state.moduleIds, m.id) })}
            >
              {m.name}
            </FacetChip>
          ))}
        </Row>
      )}
      {state.moduleIds.length > 1 && (
        <div className="flex items-center gap-2">
          <Switch
            id="history-match-all"
            checked={state.matchAll}
            onCheckedChange={(checked) => onChange({ matchAll: checked })}
          />
          <Label htmlFor="history-match-all" className="text-sm font-normal text-muted-foreground">
            Contient tous les modules choisis
          </Label>
        </div>
      )}

      <Row label="Composition">
        {HISTORY_MIXES.map((mix) => (
          <FacetChip
            key={mix}
            unit="sessions"
            pressed={state.mix === mix}
            count={facets.byMix[mix]}
            // One choice; "Un seul module" drops the combinations, which are mixed by definition
            onClick={() => onChange({ mix: state.mix === mix ? null : mix, combos: mix === "single" || state.mix === mix ? [] : state.combos })}
          >
            {labels[mix]}
          </FacetChip>
        ))}
      </Row>

      {showCombos && (
        <Row label="Combinaisons de modules">
          {combos.map((combo) => (
            <FacetChip
              key={combo.key}
              unit="sessions"
              pressed={state.combos.includes(combo.key)}
              count={combo.count}
              // Long module lists wrap instead of widening the phone sheet
              className="h-auto min-h-9 max-w-full py-1.5 text-left whitespace-normal"
              onClick={() => onChange({ combos: toggle(state.combos, combo.key), mix: "mixed" })}
            >
              {combo.label}
            </FacetChip>
          ))}
          {hidden > 0 && (
            <Button variant="ghost" size="sm" className="h-9 rounded-full" onClick={() => setAllCombos(true)}>
              Plus ({hidden})
            </Button>
          )}
        </Row>
      )}

      <Row label="Statut">
        {HISTORY_STATUSES.map((status) => (
          <FacetChip
            key={status}
            unit="sessions"
            pressed={state.statuses.includes(status)}
            count={facets.byStatus[status]}
            onClick={() => onChange({ statuses: toggle(state.statuses, status) })}
          >
            {STATUS_FILTER_LABELS[status]}
          </FacetChip>
        ))}
      </Row>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {children}
      </div>
    </div>
  );
}
