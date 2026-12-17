import { useState } from "react";
import type { CutPart } from "../types";

/** Timber and sheet parts start ticked; glass and hardware usually come from other suppliers. */
const tickedByDefault = (p: CutPart) => p.category === "solid" || p.category === "sheet";

/**
 * Which cut list parts go on the printed list, and how many units are being made.
 * Choices are kept per part id, so a part keeps its tick when the sizes change and
 * a new part starts with its category's default.
 */
export function useCutSelection(parts: CutPart[]) {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [units, setUnitsState] = useState(1);

  const isSelected = (p: CutPart) => overrides[p.id] ?? tickedByDefault(p);
  const toggle = (p: CutPart) => setOverrides((o) => ({ ...o, [p.id]: !(o[p.id] ?? tickedByDefault(p)) }));
  const setMany = (list: CutPart[], on: boolean) =>
    setOverrides((o) => ({ ...o, ...Object.fromEntries(list.map((p) => [p.id, on])) }));
  const setUnits = (n: number) => setUnitsState(Math.min(99, Math.max(1, Math.floor(n) || 1)));

  const chosen = parts.filter(isSelected);
  return { isSelected, toggle, setMany, units, setUnits, chosen };
}

export type CutSelection = ReturnType<typeof useCutSelection>;
