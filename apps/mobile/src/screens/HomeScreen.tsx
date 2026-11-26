import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  ScrollView,
} from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { BoxSashWindow, Bookcase, Cabinet, PanelDoor, PlantationShutter } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";
import { BaseTemplate } from "../types";
import { colors, shadows } from "../theme";

type RootStackParamList = {
  Home: undefined;
  Editor: { template: BaseTemplate };
  Result: any;
  Model: { templateId?: string } | undefined;
};

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "Home">;
};

// Template metadata comes straight from the geometry engine (single source of truth).
const templates: BaseTemplate[] = ([new BoxSashWindow(), new Bookcase(), new Cabinet(), new PanelDoor(), new PlantationShutter()] as Template[]).map(
  ({ id, name, description, inputs, selects, defaults }) => ({ id, name, description, inputs, selects, defaults })
);

export default function HomeScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>TimberScale</Text>
          <Text style={styles.subtitle}>Parametric Cut Lists</Text>
          <View style={styles.divider} />
        </View>

        <Text style={styles.sectionTitle}>3D Build Plans</Text>
        <View style={styles.featureRow}>
          {([
            ["cabinet", "Face-Frame Cabinet", "🗄️"],
            ["box-sash", "Box Sash Window", "🪟"],
            ["plantation-shutter", "Plantation Shutters", "🪵"],
          ] as const).map(([id, title, icon]) => (
            <TouchableOpacity
              key={id}
              style={[styles.card, styles.featureCard]}
              activeOpacity={0.8}
              onPress={() => navigation.navigate("Model", { templateId: id })}
            >
              <View style={[styles.cardIcon, { backgroundColor: colors.accent }]}>
                <Text style={styles.cardIconText}>{icon}</Text>
              </View>
              <View style={styles.cardContent}>
                <Text style={styles.cardTitle}>{title} · 3D</Text>
                <Text style={styles.cardDesc}>Orbit, explode, tap parts for sizes, step through the build.</Text>
              </View>
              <Text style={styles.cardArrow}>→</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>Select a Template</Text>

        {templates.map((template) => (
          <TouchableOpacity
            key={template.id}
            style={styles.card}
            activeOpacity={0.7}
            onPress={() => navigation.navigate("Editor", { template })}
          >
            <View style={styles.cardIcon}>
              <Text style={styles.cardIconText}>
                {template.id.includes("sash") ? "🪟" : template.id.includes("bookcase") ? "📚" : template.id.includes("cabinet") ? "🗄️" : template.id.includes("shutter") ? "🪵" : "🚪"}
              </Text>
            </View>
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>{template.name}</Text>
              <Text style={styles.cardDesc}>{template.description}</Text>
              <View style={styles.cardMeta}>
                <Text style={styles.cardMetaText}>
                  {template.inputs.filter((i) => !i.advanced).length} parameters
                </Text>
              </View>
            </View>
            <Text style={styles.cardArrow}>→</Text>
          </TouchableOpacity>
        ))}

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Choose a template to generate your cut list
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: 20, paddingTop: 16 },
  header: { marginBottom: 24 },
  title: { 
    fontSize: 36, 
    fontWeight: "800", 
    color: colors.accent,
    letterSpacing: -1,
  },
  subtitle: { 
    fontSize: 16, 
    color: colors.textSecondary, 
    marginTop: 4,
    marginBottom: 16,
  },
  divider: {
    height: 4,
    width: 60,
    backgroundColor: colors.accent,
    borderRadius: 2,
  },
  sectionTitle: { 
    fontSize: 13, 
    fontWeight: "700", 
    color: colors.textLight, 
    marginBottom: 16, 
    letterSpacing: 1.5,
    textTransform: "uppercase",
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  cardIcon: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.backgroundWarm,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  cardIconText: { fontSize: 28 },
  featureRow: { flexDirection: "row", flexWrap: "wrap", gap: 16, marginBottom: 12 },
  featureCard: { borderColor: colors.accent, borderWidth: 2, flexGrow: 1, flexBasis: 360 },
  cardContent: { flex: 1 },
  cardTitle: { 
    fontSize: 18, 
    fontWeight: "700", 
    color: colors.text,
    marginBottom: 4,
  },
  cardDesc: { 
    fontSize: 14, 
    color: colors.textSecondary, 
    marginBottom: 8,
    lineHeight: 20,
  },
  cardMeta: {
    alignSelf: "flex-start",
    backgroundColor: colors.backgroundWarm,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  cardMetaText: { 
    fontSize: 12, 
    color: colors.textSecondary,
    fontWeight: "500",
  },
  cardArrow: {
    fontSize: 20,
    color: colors.accent,
    fontWeight: "600",
    marginLeft: 8,
  },
  footer: { marginTop: 24, alignItems: "center" },
  footerText: { 
    fontSize: 14, 
    color: colors.textLight,
    textAlign: "center",
  },
});
