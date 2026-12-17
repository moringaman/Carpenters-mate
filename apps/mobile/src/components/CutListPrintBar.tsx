import React, { useState } from "react";
import { View, Text, Platform, Alert } from "react-native";
import { useTheme } from "../theme";
import { Button, Card, IconButton } from "./ui";
import type { CutPart } from "../types";
import type { CutSelection } from "../hooks/useCutSelection";
import { printCutList, shareCutListPdf } from "../utils/cutListPrint";

type Props = {
  title: string;
  parts: CutPart[];
  selection: CutSelection;
  species?: string;
  subtitle?: string;
  /** Narrow side panel: stack the controls instead of laying them out in a row. */
  compact?: boolean;
};

/** Units stepper, ticked-part count and the Print / PDF buttons above a cut list. */
export default function CutListPrintBar({ title, parts, selection, species, subtitle, compact }: Props) {
  const { colors, spacing, typography } = useTheme();
  const [busy, setBusy] = useState<"print" | "share" | null>(null);
  const { units, setUnits, chosen } = selection;
  const pieces = chosen.reduce((s, p) => s + p.qty * units, 0);

  const run = async (kind: "print" | "share") => {
    const opts = {
      title,
      parts: chosen,
      units,
      subtitle,
      species: species ? species.charAt(0).toUpperCase() + species.slice(1) : undefined,
    };
    setBusy(kind);
    try {
      await (kind === "print" ? printCutList(opts) : shareCutListPdf(opts));
    } catch (e) {
      // closing the print dialog without printing isn't worth an alert
      const msg = e instanceof Error ? e.message : String(e);
      if (!/cancel/i.test(msg)) Alert.alert("Couldn't make the cut list", msg);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card variant="elevated" style={{ marginBottom: spacing.md }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Text style={{ fontSize: typography.fontSize.sm, fontWeight: typography.fontWeight.semibold, color: colors.text }}>Units to make</Text>
          <IconButton icon="−" size="sm" accessibilityLabel="Fewer units" disabled={units <= 1} onPress={() => setUnits(units - 1)} />
          <Text style={{ fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.bold, color: colors.text, minWidth: 28, textAlign: "center", fontVariant: ["tabular-nums"] }}>{units}</Text>
          <IconButton icon="+" size="sm" accessibilityLabel="More units" disabled={units >= 99} onPress={() => setUnits(units + 1)} />
        </View>
        <Text style={{ flex: compact ? undefined : 1, minWidth: 160, fontSize: typography.fontSize.sm, color: colors.textSecondary }}>
          {`${chosen.length} of ${parts.length} parts ticked · ${pieces} pieces. Tap a part to add or remove it.`}
        </Text>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <Button variant="secondary" size="sm" disabled={chosen.length === 0 || !!busy} loading={busy === "share"} onPress={() => run("share")}>
            {Platform.OS === "web" ? "Save PDF" : "Share PDF"}
          </Button>
          <Button variant="primary" size="sm" disabled={chosen.length === 0 || !!busy} loading={busy === "print"} onPress={() => run("print")}>
            Print cut list
          </Button>
        </View>
      </View>
    </Card>
  );
}

/** The tick box at the start of a cut list row. */
export function TickBox({ on }: { on: boolean }) {
  const { colors, spacing } = useTheme();
  return (
    <View
      style={{
        width: 22,
        height: 22,
        borderRadius: 6,
        borderWidth: 2,
        borderColor: on ? colors.primary[600] : colors.textSecondary,
        backgroundColor: on ? colors.primary[600] : "transparent",
        alignItems: "center",
        justifyContent: "center",
        marginRight: spacing.sm,
      }}
    >
      {on && <Text style={{ color: colors.neutral[0], fontSize: 14, fontWeight: "800", lineHeight: 16 }}>✓</Text>}
    </View>
  );
}
