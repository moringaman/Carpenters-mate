import React, { useEffect, useState } from "react";
import { View, Text, TextInput, TouchableOpacity } from "react-native";
import type { TemplateInput } from "@carpenters-mate/shared-types";
import { InputError, validateInputs } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";
import { useTheme } from "../theme";

const fmt = (n: number) => (Number.isFinite(n) ? (Number.isInteger(n) ? `${n}` : `${+n.toFixed(2)}`) : "");

/**
 * Problems with a set of values: range errors first, then (if the ranges are
 * fine) whatever the template itself rejects when building the model.
 * Keyed by input; `_` holds a message that names no input.
 */
export function sizeErrors(template: Template, values: Record<string, number>, selects: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const p of validateInputs(template.inputs, values)) out[p.key] = p.message;
  if (Object.keys(out).length) return out;
  try {
    if (template.model) template.model(values, selects);
    else template.build(values, selects);
  } catch (e) {
    out[e instanceof InputError && template.inputs.some((i) => i.key === e.key) ? e.key : "_"] = (e as Error).message;
  }
  return out;
}

type FieldProps = {
  input: TemplateInput;
  value: number;
  onChange: (v: number) => void;
  error?: string;
  /** Tighter layout for the 3D side panel. */
  compact?: boolean;
};

/** Numeric field that keeps what you type (even half-typed or empty) and reports NaN until it parses. */
export function NumberField({ input, value, onChange, error, compact }: FieldProps) {
  const { colors, spacing, radii, typography } = useTheme();
  const [text, setText] = useState(fmt(value));
  const [inches, setInches] = useState(false);
  const toShown = (mm: number) => (inches ? fmt(+(mm / 25.4).toFixed(3)) : fmt(mm));
  // follow outside changes (reset, template switch) without fighting the user's typing
  useEffect(() => {
    const parsed = parseFloat(text);
    const asMm = inches ? parsed * 25.4 : parsed;
    if (!(Math.abs(asMm - value) < 0.05)) setText(toShown(value));
  }, [value]);
  const onText = (t: string) => {
    setText(t);
    const n = parseFloat(t.replace(",", "."));
    onChange(Number.isFinite(n) ? (inches ? Math.round(n * 25.4 * 10) / 10 : n) : NaN);
  };
  const canInch = input.unit === "mm";
  const range = input.min !== undefined && input.max !== undefined ? `${fmt(input.min)}–${fmt(input.max)}` : "";
  return (
    <View style={{ marginBottom: compact ? spacing.sm : spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Text style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary, fontWeight: "600", flexShrink: 1 }}>{input.label}</Text>
        {range ? <Text style={{ fontSize: typography.fontSize.xs, color: colors.textLight }}>{range} {input.unit === "qty" ? "" : input.unit}</Text> : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 4 }}>
        <TextInput
          value={text}
          onChangeText={onText}
          keyboardType="decimal-pad"
          selectTextOnFocus
          accessibilityLabel={input.label}
          style={{
            flex: 1, height: compact ? 46 : 50, borderWidth: error ? 2 : 1, borderColor: error ? colors.error.DEFAULT : colors.inputBorder,
            borderRadius: radii.md, paddingHorizontal: spacing.md, fontSize: typography.fontSize.lg, color: colors.text,
            backgroundColor: colors.input, fontVariant: ["tabular-nums"],
          }}
        />
        {canInch ? (
          <TouchableOpacity
            onPress={() => { const next = !inches; setInches(next); setText(next ? fmt(+(value / 25.4).toFixed(3)) : fmt(value)); }}
            style={{ marginLeft: spacing.xs, minWidth: 52, height: compact ? 46 : 50, alignItems: "center", justifyContent: "center", backgroundColor: colors.peach[100], borderRadius: radii.full }}
          >
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.primary[700], fontWeight: "700" }}>{inches ? "in" : "mm"}</Text>
          </TouchableOpacity>
        ) : (
          <Text style={{ marginLeft: spacing.sm, minWidth: 30, color: colors.textSecondary }}>{input.unit === "qty" ? "" : input.unit}</Text>
        )}
      </View>
      {error ? (
        <Text style={{ color: colors.error.DEFAULT, marginTop: 4, fontSize: typography.fontSize.sm, fontWeight: "600" }}>{error}</Text>
      ) : input.hint ? (
        <Text style={{ color: colors.textLight, marginTop: 4, fontSize: typography.fontSize.xs }}>{input.hint}</Text>
      ) : null}
    </View>
  );
}

type Props = {
  template: Template;
  values: Record<string, number>;
  onChange: (key: string, v: number) => void;
  errors: Record<string, string>;
  compact?: boolean;
  /** Main inputs are shown in two columns when there is room. */
  columns?: 1 | 2;
  advancedInitiallyOpen?: boolean;
};

/** Main inputs, then the template's "Advanced" shop sizes in a collapsible section. */
export function SizeFields({ template, values, onChange, errors, compact, columns = 1, advancedInitiallyOpen = false }: Props) {
  const { colors, spacing, radii, typography } = useTheme();
  const [open, setOpen] = useState(advancedInitiallyOpen);
  const main = template.inputs.filter((i) => !i.advanced);
  const adv = template.inputs.filter((i) => i.advanced);
  const advErrors = adv.filter((i) => errors[i.key]).length;
  const changed = adv.filter((i) => (values[i.key] ?? i.default) !== i.default).length;

  const grid = (list: TemplateInput[]) => (
    <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: columns === 2 ? -spacing.xs : 0 }}>
      {list.map((i) => (
        <View key={`${template.id}-${i.key}`} style={{ width: columns === 2 ? "50%" : "100%", paddingHorizontal: columns === 2 ? spacing.xs : 0 }}>
          <NumberField input={i} value={values[i.key] ?? i.default} onChange={(v) => onChange(i.key, v)} error={errors[i.key]} compact={compact} />
        </View>
      ))}
    </View>
  );

  return (
    <View>
      {grid(main)}
      {errors._ ? (
        <Text style={{ color: colors.error.DEFAULT, fontWeight: "600", marginBottom: spacing.sm }}>{errors._}</Text>
      ) : null}
      {adv.length > 0 && (
        <View style={{ borderWidth: 1, borderColor: advErrors ? colors.error.DEFAULT : colors.glassBorder, borderRadius: radii.lg, backgroundColor: colors.glassMuted, marginTop: spacing.xs }}>
          <TouchableOpacity
            onPress={() => setOpen(!open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={{ flexDirection: "row", alignItems: "center", padding: spacing.md, minHeight: 56 }}
          >
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.glassStrong, alignItems: "center", justifyContent: "center", marginRight: spacing.sm }}><Text style={{ fontSize: 18, lineHeight: 22, color: colors.primary[600], fontWeight: "700" }}>{open ? "⌄" : "›"}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", color: colors.text, fontSize: typography.fontSize.md }}>Advanced</Text>
              <Text style={{ color: colors.textSecondary, fontSize: typography.fontSize.xs }}>
                {adv.length} shop sizes{changed ? ` · ${changed} changed` : " · standard"}
              </Text>
            </View>
            {advErrors > 0 && (
              <View style={{ backgroundColor: colors.error.DEFAULT, borderRadius: radii.full, paddingHorizontal: 10, paddingVertical: 3 }}>
                <Text style={{ color: "#fff", fontWeight: "700", fontSize: 12 }}>{advErrors} to fix</Text>
              </View>
            )}
          </TouchableOpacity>
          {open && (
            <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.sm }}>
              {grid(adv)}
              {changed > 0 && (
                <TouchableOpacity
                  onPress={() => adv.forEach((i) => onChange(i.key, i.default))}
                  style={{ alignSelf: "flex-start", paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radii.full, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassStrong, marginBottom: spacing.sm }}
                >
                  <Text style={{ fontWeight: "700", color: colors.text }}>Reset advanced to standard</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      )}
    </View>
  );
}
