import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { BuildStep } from "@carpenters-mate/shared-types";

import { useTheme } from "../../theme";

export type DetailLevel = "beginner" | "expert";

const LEVEL_KEY = "buildPlan.detailLevel";

/** Beginner / expert detail for the build steps, remembered between sessions. */
export function useDetailLevel(): [DetailLevel, (l: DetailLevel) => void] {
  const [level, setLevel] = useState<DetailLevel>("beginner");
  useEffect(() => {
    AsyncStorage.getItem(LEVEL_KEY)
      .then((v) => { if (v === "beginner" || v === "expert") setLevel(v); })
      .catch(() => undefined);
  }, []);
  const set = (l: DetailLevel) => {
    setLevel(l);
    AsyncStorage.setItem(LEVEL_KEY, l).catch(() => undefined);
  };
  return [level, set];
}

/** "Before you start" list, shown above step 1 for beginners. */
export function BeforeYouStart({ items }: { items: string[] }) {
  const { colors, spacing, radii } = useTheme();
  const [open, setOpen] = useState(true);
  return (
    <View style={{ backgroundColor: colors.glassStrong, borderRadius: radii.lg, padding: spacing.md, marginTop: spacing.sm, borderWidth: 1, borderColor: colors.glassBorder }}>
      <TouchableOpacity onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8}>
        <Text style={[styles.title, { color: colors.text, marginBottom: open ? 8 : 0 }]}>{open ? "▾" : "▸"}  Before you start</Text>
      </TouchableOpacity>
      {open && <Bullets items={items} />}
    </View>
  );
}

/** The beginner detail for one step: why, marking out, what to do, checks, safety, mistakes and the words it uses. */
export function StepGuideDetail({ step, top, settingOut, dimensions }: { step: BuildStep; top?: React.ReactNode; settingOut?: React.ReactNode; dimensions?: React.ReactNode }) {
  const { colors, spacing, radii } = useTheme();
  const g = step.guide;
  const [showTerms, setShowTerms] = useState(false);
  useEffect(() => setShowTerms(false), [step.n]);
  if (!g) return null;
  return (
    <>
      <Text style={{ color: colors.text, lineHeight: 22, marginTop: spacing.xs, fontSize: 15 }}>{g.why}</Text>
      {top}
      {!!g.markingOut?.length && (
        <Block title="Marking out">
          <Numbered items={g.markingOut} />
        </Block>
      )}
      {settingOut}
      <Block title="What to do">
        <Numbered items={g.how} />
      </Block>
      {dimensions}
      {!!g.checks?.length && (
        <View style={{ backgroundColor: colors.success.light, padding: spacing.md, borderRadius: radii.lg, marginTop: spacing.md }}>
          <Text style={[styles.title, { color: colors.success.dark }]}>✓  Check it</Text>
          <Bullets items={g.checks} />
        </View>
      )}
      {!!g.safety?.length && (
        <View style={{ backgroundColor: colors.error.light, padding: spacing.md, borderRadius: radii.lg, marginTop: spacing.sm }}>
          <Text style={[styles.title, { color: colors.error.dark }]}>⚠  Stay safe</Text>
          <Bullets items={g.safety} />
        </View>
      )}
      {!!g.mistakes?.length && (
        <View style={{ backgroundColor: colors.warning.light, padding: spacing.md, borderRadius: radii.lg, marginTop: spacing.sm }}>
          <Text style={[styles.title, { color: colors.warning.dark }]}>Common mistakes</Text>
          <Bullets items={g.mistakes} />
        </View>
      )}
      {!!step.terms?.length && (
        <View style={{ marginTop: spacing.md }}>
          <TouchableOpacity onPress={() => setShowTerms(!showTerms)} accessibilityRole="button" accessibilityState={{ expanded: showTerms }} hitSlop={8}
            style={{ paddingVertical: 10, paddingHorizontal: spacing.md, borderRadius: radii.full, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassStrong, alignSelf: "flex-start" }}>
            <Text style={{ color: colors.text, fontWeight: "700" }}>{showTerms ? "▾" : "▸"}  Words in this step ({step.terms.length})</Text>
          </TouchableOpacity>
          {showTerms && (
            <View style={{ marginTop: spacing.sm }}>
              {step.terms.map((t) => (
                <Text key={t.term} style={[styles.li, { color: colors.text }]}>
                  <Text style={{ fontWeight: "800" }}>{t.term}: </Text>{t.meaning}
                </Text>
              ))}
            </View>
          )}
        </View>
      )}
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ marginTop: spacing.md }}>
      <Text style={[styles.section, { color: colors.textSecondary }]}>{title}</Text>
      {children}
    </View>
  );
}

function Numbered({ items }: { items: string[] }) {
  const { colors } = useTheme();
  return (
    <>
      {items.map((t, i) => (
        <View key={i} style={{ flexDirection: "row", marginBottom: 8 }}>
          <Text style={{ width: 26, fontWeight: "800", color: colors.primary[600], fontVariant: ["tabular-nums"], lineHeight: 21 }}>{i + 1}.</Text>
          <Text style={{ flex: 1, color: colors.text, lineHeight: 21 }}>{t}</Text>
        </View>
      ))}
    </>
  );
}

function Bullets({ items }: { items: string[] }) {
  const { colors } = useTheme();
  return (
    <>
      {items.map((t, i) => (
        <View key={i} style={{ flexDirection: "row", marginBottom: 6 }}>
          <Text style={{ width: 16, color: colors.text, lineHeight: 21 }}>•</Text>
          <Text style={{ flex: 1, color: colors.text, lineHeight: 21 }}>{t}</Text>
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: "800", marginBottom: 8 },
  section: { fontSize: 12, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", marginBottom: 8, marginTop: 4 },
  li: { marginBottom: 6, lineHeight: 20 },
});
