import React, { useMemo, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, SafeAreaView, useWindowDimensions } from "react-native";
import Svg, { Rect, Line, Text as SvgText } from "react-native-svg";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";

import { BoxSashWindow, Bookcase, Cabinet, PanelDoor, PlantationShutter } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";
import { BaseTemplate, BuildResult } from "../types";
import { useTheme } from "../theme";
import { Button, SectionHeader } from "../components/ui";
import { SizeFields, sizeErrors } from "../components/SizeFields";

const TEMPLATES: Template[] = [
  new BoxSashWindow(),
  new Bookcase(),
  new Cabinet(),
  new PanelDoor(),
  new PlantationShutter(),
];

const TAB_LABELS = ["Box Sash", "Bookcase", "Cabinet", "Panel Door", "Shutters"];

type RootStackParamList = {
  Home: undefined;
  Editor: { template?: BaseTemplate };
  Result: BuildResult;
};

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "Editor">;
  route: RouteProp<RootStackParamList, "Editor">;
};

export default function EditorScreen({ navigation, route }: Props) {
  const { colors, spacing, typography, radii, shadows } = useTheme();

  const routeTemplate = route.params?.template;
  const initialIdx = routeTemplate
    ? Math.max(0, TEMPLATES.findIndex((t) => t.id === routeTemplate.id))
    : 0;

  const [selectedIdx, setSelectedIdx] = useState(initialIdx);
  const template = TEMPLATES[selectedIdx];

  const [values, setValues] = useState<Record<string, number>>(
    Object.fromEntries(template.inputs.map((i) => [i.key, i.default]))
  );
  const [selects, setSelects] = useState<Record<string, string>>(
    Object.fromEntries((template.selects ?? []).map((s) => [s.key, s.default]))
  );

  const handleTemplateChange = (idx: number) => {
    setSelectedIdx(idx);
    const t = TEMPLATES[idx];
    setValues(Object.fromEntries(t.inputs.map((i) => [i.key, i.default])));
    setSelects(Object.fromEntries((t.selects ?? []).map((s) => [s.key, s.default])));
  };

  const { width: screenW } = useWindowDimensions();
  const errors = useMemo(() => sizeErrors(template, values, selects), [template, values, selects]);
  const hasErrors = Object.keys(errors).length > 0;
  const [buildError, setBuildError] = useState<string | null>(null);

  const handleCalculate = () => {
    if (hasErrors) return;
    try {
      const result = template.build(values, selects);
      setBuildError(null);
      navigation.navigate("Result", result as BuildResult);
    } catch (err) {
      setBuildError((err as Error).message);
    }
  };

  // the preview keeps a sane shape while a size is half-typed or out of range
  const sane = (v: number | undefined, fallback: number) => (v !== undefined && Number.isFinite(v) && v > 0 ? v : fallback);
  const W = sane(values.W, 900);
  const H = sane(values.H, 1200);
  const SVG_MAX = 200;
  const scale = Math.min(SVG_MAX / Math.max(W, 1), SVG_MAX / Math.max(H, 1)) * 0.85;
  const fW = W * scale;
  const fH = H * scale;
  const PAD = 28;
  const svgW = fW + PAD * 2;
  const svgH = fH + PAD * 2;
  const stileW = sane(values.stileWidth, template.defaults.stileWidth ?? 44) * scale;
  const railW = sane(values.railWidth, template.defaults.railWidth ?? 44) * scale;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          gap: spacing.xs,
          ...shadows.sm,
        }}
      >
        {TEMPLATES.map((t, i) => (
          <TouchableOpacity
            key={t.id}
            style={{
              flex: 1,
              paddingVertical: spacing.sm,
              alignItems: "center",
              borderRadius: radii.md,
              backgroundColor:
                selectedIdx === i ? colors.primary[500] : colors.neutral[100],
            }}
            onPress={() => handleTemplateChange(i)}
            activeOpacity={0.7}
          >
            <Text
              style={{
                fontSize: typography.fontSize.xs,
                fontWeight:
                  selectedIdx === i
                    ? typography.fontWeight.bold
                    : typography.fontWeight.medium,
                color:
                  selectedIdx === i ? colors.neutral[0] : colors.textSecondary,
              }}
            >
              {TAB_LABELS[i]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing["2xl"] }}
        keyboardShouldPersistTaps="handled"
      >
        <SectionHeader title="Dimensions" />
        <View style={{ marginBottom: spacing.lg }}>
          <SizeFields
            key={template.id}
            template={template}
            values={values}
            errors={errors}
            columns={screenW >= 768 ? 2 : 1}
            onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
          />
        </View>

        {(template.selects ?? []).length > 0 && (
          <>
            <SectionHeader title="Materials" />
            <View style={{ marginBottom: spacing.lg }}>
              {(template.selects ?? []).map((select) => (
                <View key={select.key} style={{ marginBottom: spacing.md }}>
                  <Text
                    style={{
                      fontSize: typography.fontSize.sm,
                      color: colors.textSecondary,
                      marginBottom: spacing.xs,
                      fontWeight: typography.fontWeight.medium,
                    }}
                  >
                    {select.label}
                  </Text>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                    {select.options.map((opt) => {
                      const active = selects[select.key] === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={{
                            paddingVertical: spacing.sm,
                            paddingHorizontal: spacing.md,
                            borderRadius: radii.lg,
                            borderWidth: 1.5,
                            borderColor: active ? colors.primary[500] : colors.inputBorder,
                            backgroundColor: active ? colors.primary[50] : colors.surface,
                          }}
                          onPress={() =>
                            setSelects((prev) => ({ ...prev, [select.key]: opt.value }))
                          }
                          activeOpacity={0.75}
                        >
                          <Text
                            style={{
                              fontSize: typography.fontSize.sm,
                              color: active ? colors.primary[600] : colors.text,
                              fontWeight: active
                                ? typography.fontWeight.semibold
                                : typography.fontWeight.medium,
                            }}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <SectionHeader title="Preview" />
        <View
          style={{
            backgroundColor: colors.backgroundWarm,
            borderRadius: radii.xl,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: "center",
            justifyContent: "center",
            padding: spacing.md,
            marginBottom: spacing.lg,
            ...shadows.sm,
          }}
        >
          <Svg width={svgW} height={svgH}>
            <Rect
              x={PAD}
              y={PAD}
              width={fW}
              height={fH}
              stroke={colors.neutral[700]}
              strokeWidth={3}
              fill="none"
            />

            {template.id === "box-sash" ? (
              <>
                <Rect
                  x={PAD + stileW}
                  y={PAD + railW}
                  width={fW - stileW * 2}
                  height={fH / 2 - railW * 1.5}
                  stroke={colors.primary[500]}
                  strokeWidth={1.5}
                  fill={colors.primary[100]}
                  fillOpacity={0.5}
                />
                <Rect
                  x={PAD + stileW}
                  y={PAD + fH / 2 + railW * 0.5}
                  width={fW - stileW * 2}
                  height={fH / 2 - railW * 1.5}
                  stroke={colors.primary[500]}
                  strokeWidth={1.5}
                  fill={colors.primary[100]}
                  fillOpacity={0.5}
                />
                <Line
                  x1={PAD}
                  y1={PAD + fH / 2}
                  x2={PAD + fW}
                  y2={PAD + fH / 2}
                  stroke={colors.neutral[600]}
                  strokeWidth={2.5}
                />
                <Rect
                  x={PAD + stileW / 2}
                  y={PAD + railW / 2}
                  width={fW - stileW}
                  height={fH / 2 - railW / 2}
                  stroke={colors.neutral[500]}
                  strokeWidth={1}
                  fill="none"
                />
                <Rect
                  x={PAD + stileW / 2}
                  y={PAD + fH / 2}
                  width={fW - stileW}
                  height={fH / 2 - railW / 2}
                  stroke={colors.neutral[500]}
                  strokeWidth={1}
                  fill="none"
                />
              </>
            ) : (
              <Rect
                x={PAD + stileW}
                y={PAD + railW}
                width={fW - stileW * 2}
                height={fH - railW * 2}
                stroke={colors.neutral[400]}
                strokeWidth={1}
                strokeDasharray="6,4"
                fill={colors.neutral[50]}
                fillOpacity={0.4}
              />
            )}

            <Line
              x1={PAD}
              y1={PAD - 12}
              x2={PAD + fW}
              y2={PAD - 12}
              stroke={colors.textLight}
              strokeWidth={1}
            />
            <SvgText
              x={PAD + fW / 2}
              y={PAD - 15}
              fontSize={9}
              fill={colors.textLight}
              textAnchor="middle"
            >
              {W}mm
            </SvgText>

            <Line
              x1={PAD - 12}
              y1={PAD}
              x2={PAD - 12}
              y2={PAD + fH}
              stroke={colors.textLight}
              strokeWidth={1}
            />
            <SvgText
              x={PAD - 18}
              y={PAD + fH / 2}
              fontSize={9}
              fill={colors.textLight}
              textAnchor="middle"
              rotation={-90}
              originX={PAD - 18}
              originY={PAD + fH / 2}
            >
              {H}mm
            </SvgText>
          </Svg>
        </View>
      </ScrollView>

      <View
        style={{
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          padding: spacing.md,
          ...shadows.md,
        }}
      >
        {(hasErrors || buildError) && (
          <Text style={{ color: colors.error.DEFAULT, fontWeight: "600", marginBottom: spacing.sm }}>
            {buildError ?? `Fix ${Object.keys(errors).length === 1 ? "the highlighted size" : `${Object.keys(errors).length} highlighted sizes`} to calculate`}
          </Text>
        )}
        <Button variant="primary" size="lg" onPress={handleCalculate} disabled={hasErrors} style={{ alignSelf: "stretch" }}>
          Calculate
        </Button>
      </View>
    </SafeAreaView>
  );
}
