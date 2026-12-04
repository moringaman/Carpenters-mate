import React from "react";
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
import { colors, gradients, radii, shadows } from "../theme";
import { Backdrop, Gradient, Heading } from "../components/ui";

type RootStackParamList = {
  Home: undefined;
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

/** Short card blurbs; a design without one falls back to its description. */
const BLURBS: Record<string, string> = {
  cabinet: "Doors, shelves and face frame",
  "box-sash": "Sashes, box, weights and glass",
  "plantation-shutter": "Louvres, frames and bi-folds",
  "panel-door": "1 to 6 panels, stiles, rails and muntins",
  bookcase: "Platform, shelves, face frame and skirting",
};

// One card per design; each opens one page with its 3D model and 2D plan.
const DESIGNS = engineTemplates
  .map((t) => [t.id, t.name, iconFor(t.id), BLURBS[t.id] ?? t.description] as const);

export default function HomeScreen({ navigation }: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  // every design fits above the fold: three across on a tablet in landscape, two on a smaller one
  const cols = width >= 1000 ? 3 : width >= 640 ? 2 : 1;
  // phones: slim one-line rows so all six still fit on the first screen
  const slim = cols === 1;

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

          <Heading light="Plan, cut and" bold="build to size" size={wide ? 38 : 30} style={{ marginBottom: 4 }} />
          <Text style={styles.lede}>Pick a design, enter your sizes and get a 3D model, a 2D plan, cut list, costs and build steps.</Text>

          <View style={styles.grid}>
            {DESIGNS.map(([id, title, icon, blurb]) => (
              <View key={id} style={{ width: `${100 / cols}%`, padding: slim ? 5 : 7 }}>
                <TouchableOpacity
                  style={[styles.card, styles.designCard, slim && styles.slimCard]}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate("Model", { templateId: id })}
                  accessibilityLabel={`Open ${title}`}
                >
                  <Gradient colors={gradients.peach} direction="diagonal" style={[styles.cardIcon, slim && styles.slimIcon]}>
                    <Text style={[styles.cardIconText, slim && { fontSize: 22 }]}>{icon}</Text>
                  </Gradient>
                  <View style={styles.cardContent}>
                    <Text style={styles.cardTitle} numberOfLines={1}>{title}</Text>
                    <Text style={styles.cardDesc} numberOfLines={slim ? 1 : 2}>{blurb}</Text>
                    {!slim && <View style={styles.chip3d}><Text style={styles.chip3dText}>3D · 2D</Text></View>}
                  </View>
                  <View style={styles.arrowBtn}>
                    <Text style={styles.arrowText}>↗</Text>
                  </View>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
    </Backdrop>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, paddingTop: 20, paddingBottom: 48 },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  brand: { flexDirection: "row", alignItems: "center", gap: 12 },
  brandMark: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  brandMarkText: { color: "#fff", fontWeight: "800", fontSize: 15, letterSpacing: 0.5 },
  brandName: { fontSize: 17, fontWeight: "800", color: colors.text },
  brandSub: { fontSize: 13, color: colors.textSecondary },
  lede: { fontSize: 16, color: colors.textSecondary, maxWidth: 560, lineHeight: 23, marginBottom: 18 },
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
  designCard: { flexDirection: "row", alignItems: "center", minHeight: 128 },
  slimCard: { minHeight: 0, paddingVertical: 12, paddingHorizontal: 14 },
  slimIcon: { width: 44, height: 44, borderRadius: 22, marginRight: 12 },
  cardIcon: { width: 60, height: 60, borderRadius: 30, justifyContent: "center", alignItems: "center", marginRight: 16 },
  cardIconText: { fontSize: 28 },
  cardContent: { flex: 1 },
  cardTitle: { fontSize: 18, fontWeight: "600", color: colors.text, marginBottom: 3, letterSpacing: -0.2 },
  cardDesc: { fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
  chip3d: { alignSelf: "flex-start", paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.full, backgroundColor: colors.peach[200], marginTop: 8 },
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
