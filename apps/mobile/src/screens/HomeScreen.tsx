import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  useWindowDimensions,
  StatusBar,
} from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { BoxSashWindow, Bookcase, Cabinet, KitchenBaseUnit, PanelDoor, PlantationShutter } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";
import { BaseTemplate } from "../types";
import { colors, gradients, radii, shadows } from "../theme";
import { Backdrop, Gradient, Heading, HatchedProgress, PillTabs, Stat } from "../components/ui";

type RootStackParamList = {
  Home: undefined;
  Editor: { template: BaseTemplate };
  Result: any;
  Model: { templateId?: string } | undefined;
};

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "Home">;
};

const iconFor = (id: string) =>
  id.includes("sash") ? "🪟" : id.includes("kitchen") ? "🍳" : id.includes("bookcase") ? "📚" : id.includes("cabinet") ? "🗄️" : id.includes("shutter") ? "🪵" : "🚪";

// Template metadata comes straight from the geometry engine (single source of truth).
const engineTemplates: Template[] = [new BoxSashWindow(), new Bookcase(), new Cabinet(), new KitchenBaseUnit(), new PanelDoor(), new PlantationShutter()];
const templates: BaseTemplate[] = engineTemplates.map(
  ({ id, name, description, inputs, selects, defaults }) => ({ id, name, description, inputs, selects, defaults })
);

/** Short card blurbs; a design without one falls back to its description. */
const BLURBS: Record<string, string> = {
  cabinet: "Doors, shelves and face frame",
  "box-sash": "Sashes, box, weights and glass",
  "plantation-shutter": "Louvres, frames and bi-folds",
  "panel-door": "1 to 6 panels, stiles, rails and muntins",
  bookcase: "Platform, shelves, face frame and skirting",
};

// Every design that builds a 3D model gets a 3D card, so new models show up here automatically.
const FEATURED = engineTemplates
  .filter((t) => typeof t.model === "function")
  .map((t) => [t.id, t.name, iconFor(t.id), BLURBS[t.id] ?? t.description] as const);

export default function HomeScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const cols = width >= 1100 ? 3 : width >= 700 ? 2 : 1;
  const totalParams = templates.reduce((n, t) => n + t.inputs.length, 0);
  // 3D models and 2D plans sit on separate tabs so the screen doesn't stack both lists.
  const [section, setSection] = useState<"3d" | "2d">("3d");

  return (
    <Backdrop>
      <SafeAreaView style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.content, { paddingTop: (StatusBar.currentHeight ?? 0) + 20 }, wide && { paddingHorizontal: 40 }]}>
          <View style={styles.topBar}>
            <View style={styles.brand}>
              <Gradient colors={gradients.accent} direction="diagonal" style={styles.brandMark}>
                <Text style={styles.brandMarkText}>CM</Text>
              </Gradient>
              <View>
                <Text style={styles.brandName}>Carpenter's Mate</Text>
                <Text style={styles.brandSub}>Joinery build plans</Text>
              </View>
            </View>
          </View>

          <Heading light="Plan, cut and" bold="build to size" size={wide ? 44 : 34} style={{ marginBottom: 6 }} />
          <Text style={styles.lede}>Pick a design, enter your sizes and get a 3D model, cut list, costs and build steps.</Text>

          <PillTabs
            tabs={[
              { id: "3d", label: "3D models", badge: FEATURED.length },
              { id: "2d", label: "2D plans", badge: templates.length },
            ] as { id: "3d" | "2d"; label: string; badge: number }[]}
            value={section}
            onChange={(id) => setSection(id as "3d" | "2d")}
            style={{ marginBottom: 20 }}
          />

          {section === "3d" && (
          <View style={[styles.heroRow, { flexDirection: wide ? "row" : "column" }]}>
            <View style={[styles.hero, wide && { flex: 0.9 }]}>
              <Gradient colors={["rgba(255,255,255,0.95)", "rgba(255,255,255,0.7)", "rgba(246,217,196,0.85)", "rgba(242,193,78,0.55)"]} locations={[0, 0.45, 0.8, 1]} style={StyleSheet.absoluteFill} />
              <Text style={styles.heroLabel}>3D build plans</Text>
              <Stat value={FEATURED.length} unit={`of ${templates.length}`} size="xl" />
              <Text style={styles.heroCaption}>designs have a full 3D model with exploded view and step-by-step build.</Text>
              <HatchedProgress value={FEATURED.length / templates.length} height={16} style={{ marginTop: 18 }} />
              <View style={styles.heroStats}>
                <Stat value={templates.length} label="Designs" size="md" />
                <Stat value={totalParams} label="Adjustable sizes" size="md" />
              </View>
            </View>

            <View style={[{ gap: 14 }, wide && { flex: 1.1 }]}>
              {FEATURED.map(([id, title, icon, blurb]) => (
                <TouchableOpacity
                  key={id}
                  style={[styles.card, styles.featureCard]}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate("Model", { templateId: id })}
                >
                  <Gradient colors={gradients.peach} direction="diagonal" style={styles.cardIcon}>
                    <Text style={styles.cardIconText}>{icon}</Text>
                  </Gradient>
                  <View style={styles.cardContent}>
                    <Text style={styles.cardTitle}>{title}</Text>
                    <Text style={styles.cardDesc}>{blurb} · orbit, explode, tap parts for sizes</Text>
                  </View>
                  <View style={styles.chip3d}><Text style={styles.chip3dText}>3D</Text></View>
                  <View style={styles.arrowBtn}>
                    <Text style={styles.arrowText}>↗</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          )}

          {section === "2d" && (
          <>
          <Text style={styles.sectionTitle}>Cut lists and build plans · all designs</Text>
          <View style={styles.grid}>
            {templates.map((template) => (
              <View key={template.id} style={{ width: `${100 / cols}%`, padding: 7 }}>
                <TouchableOpacity
                  style={[styles.card, styles.gridCard]}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate("Editor", { template })}
                >
                  <View style={styles.gridTop}>
                    <View style={styles.cardIconSmall}><Text style={{ fontSize: 24 }}>{iconFor(template.id)}</Text></View>
                    <View style={styles.roundBtn}><Text style={styles.roundBtnText}>↗</Text></View>
                  </View>
                  <Text style={styles.cardTitle}>{template.name}</Text>
                  <Text style={styles.cardDesc} numberOfLines={2}>{template.description}</Text>
                  <View style={styles.cardMeta}>
                    <Text style={styles.cardMetaText}>{template.inputs.filter((i) => !i.advanced).length} sizes</Text>
                  </View>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          </>
          )}
        </ScrollView>
      </SafeAreaView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, paddingTop: 20, paddingBottom: 48 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 28 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12 },
  brandMark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  brandMarkText: { color: "#fff", fontWeight: "800", fontSize: 15, letterSpacing: 0.5 },
  brandName: { fontSize: 17, fontWeight: "800", color: colors.text },
  brandSub: { fontSize: 13, color: colors.textSecondary },
  lede: { fontSize: 16, color: colors.textSecondary, maxWidth: 560, lineHeight: 23, marginBottom: 24 },
  heroRow: { gap: 16, marginBottom: 32 },
  hero: {
    borderRadius: radii.xl, padding: 28, overflow: "hidden",
    borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glass, ...shadows.md,
  },
  heroLabel: { fontSize: 13, fontWeight: "700", color: colors.textSecondary, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 6 },
  heroCaption: { fontSize: 15, color: colors.textSecondary, lineHeight: 21, maxWidth: 360, marginTop: 4 },
  heroStats: { flexDirection: "row", gap: 40, marginTop: 22 },
  sectionTitle: {
    fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 8, marginLeft: 2,
    letterSpacing: 1.4, textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.glass,
    borderRadius: radii.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    ...shadows.card,
  },
  featureCard: { flexDirection: "row", alignItems: "center", flex: 1 },
  cardIcon: { width: 60, height: 60, borderRadius: 30, justifyContent: "center", alignItems: "center", marginRight: 16 },
  cardIconText: { fontSize: 28 },
  cardContent: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: "600", color: colors.text, marginBottom: 3, letterSpacing: -0.2 },
  cardDesc: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  chip3d: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.full, backgroundColor: colors.peach[200], marginHorizontal: 12 },
  chip3dText: { fontSize: 12, fontWeight: "800", color: colors.primary[700] },
  arrowBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, ...shadows.sm },
  arrowText: { color: colors.text, fontSize: 18, fontWeight: "600" },
  grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -7 },
  gridCard: { minHeight: 180 },
  gridTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 },
  cardIconSmall: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.peach[100], alignItems: "center", justifyContent: "center" },
  roundBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  roundBtnText: { fontSize: 16, color: colors.text },
  cardMeta: { alignSelf: "flex-start", backgroundColor: colors.glassStrong, paddingHorizontal: 12, paddingVertical: 5, borderRadius: radii.full, marginTop: 12, borderWidth: 1, borderColor: colors.border },
  cardMetaText: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
});
