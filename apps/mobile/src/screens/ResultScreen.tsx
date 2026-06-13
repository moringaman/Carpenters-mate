import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
  Alert,
} from "react-native";
import * as Clipboard from "expo-clipboard";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";

import { BuildResult, CutPart, WeightResult } from "../types";
import { colors, shadows } from "../theme";
import { formatCutListForClipboard, formatBookcaseCutListForClipboard, formatCabinetCutListForClipboard, formatPanelDoorCutListForClipboard } from "../utils/geometry";
import TimberPriceCard from "../components/TimberPriceCard";

type RootStackParamList = {
  Home: undefined;
  Editor: any;
  Result: BuildResult;
};

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "Result">;
  route: RouteProp<RootStackParamList, "Result">;
};

export default function ResultScreen({ route }: Props) {
  const { cutList, glass, weights, inputs, selects, templateId } = route.params;
  const isBookcase = templateId?.startsWith("bookcase");
  const isCabinet = templateId?.startsWith("cabinet");
  const isPanelDoor = templateId?.startsWith("panel");
  const woodSpecies = selects?.woodSpecies || "pine";

  const handleCopy = async () => {
    let text: string;
    if (isBookcase) {
      text = formatBookcaseCutListForClipboard(cutList, inputs);
    } else if (isCabinet) {
      text = formatCabinetCutListForClipboard(cutList, inputs);
    } else if (isPanelDoor) {
      text = formatPanelDoorCutListForClipboard(cutList, inputs);
    } else {
      text = formatCutListForClipboard(cutList, glass, weights as WeightResult);
    }
    await Clipboard.setStringAsync(text);
    Alert.alert("Copied!", "Cut list copied to clipboard");
  };

  const sheetParts = cutList.filter((p) => p.category === "sheet");
  const solidParts = cutList.filter((p) => p.category === "solid");
  const glassParts = cutList.filter((p) => p.category === "glass");
  const hardwareParts = cutList.filter((p) => p.category === "hardware");

  const totalTimber = [...sheetParts, ...solidParts].reduce(
    (sum, p) => sum + (p.category === 'sheet' ? p.length * p.width * p.qty : p.length * p.qty),
    0
  );

  const renderParts = (parts: CutPart[]) =>
    parts.map((part) => (
      <View key={part.id} style={styles.row}>
        <View style={styles.partInfo}>
          <Text style={styles.qty}>{part.qty}x</Text>
          <View style={styles.partDetails}>
            <Text style={styles.partName}>{part.name}</Text>
            {part.notes && (
              <Text style={styles.partNote}>{part.notes}</Text>
            )}
          </View>
        </View>
        <Text style={styles.dims}>
          {part.category === "hardware" && weights
            ? part.notes?.includes("weight")
              ? `${weights.counterweightPerSide}kg`
              : ""
            : `${part.length} × ${part.width} × ${part.thickness}`}
        </Text>
      </View>
    ));

  if (isBookcase) {
    return (
      <SafeAreaView style={styles.container}>
        <ScrollView style={styles.scroll}>
          <Text style={styles.title}>Build Plan</Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>CASE</Text>
            {renderParts(sheetParts.filter((p) => p.id.startsWith("case-")))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>FACE FRAME</Text>
            {renderParts(sheetParts.filter((p) => p.id.startsWith("face-")))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SHELVES</Text>
            {renderParts(sheetParts.filter((p) => p.id.startsWith("shelf-")))}
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Shelves:</Text>
              <Text style={styles.totalValue}>{sheetParts.filter((p) => p.id.startsWith("shelf-")).length}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>BASE</Text>
            {renderParts(sheetParts.filter((p) => p.id.startsWith("skirt-") || p.id.startsWith("platform-")))}
          </View>

          {sheetParts.filter((p) => p.id.startsWith("facia-")).length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>FASCIA</Text>
              {renderParts(sheetParts.filter((p) => p.id.startsWith("facia-")))}
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SUMMARY</Text>
            <View style={styles.row}>
              <Text>Height</Text>
              <Text style={styles.value}>{inputs.H}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Width</Text>
              <Text style={styles.value}>{inputs.W}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Depth</Text>
              <Text style={styles.value}>{inputs.D}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Wood Species</Text>
              <Text style={styles.value}>{woodSpecies.charAt(0).toUpperCase() + woodSpecies.slice(1)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Timber:</Text>
              <Text style={styles.totalValue}>{totalTimber}mm</Text>
            </View>
          </View>

          <TimberPriceCard cutList={cutList} woodSpecies={woodSpecies} />

          <TouchableOpacity style={styles.copyButton} onPress={handleCopy}>
            <Text style={styles.copyButtonText}>Copy to Clipboard</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (isCabinet) {
    const cabinetParts = sheetParts.filter((p) => p.id.startsWith("cab-"));
    const doorParts = cabinetParts.filter((p) => p.id.includes("door"));
    const caseParts = cabinetParts.filter((p) => !p.id.includes("door"));

    return (
      <SafeAreaView style={styles.container}>
        <ScrollView style={styles.scroll}>
          <Text style={styles.title}>Build Plan</Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>CABINET CASE</Text>
            {renderParts(caseParts)}
          </View>

          {doorParts.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>DOORS</Text>
              {renderParts(doorParts)}
            </View>
          )}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SUMMARY</Text>
            <View style={styles.row}>
              <Text>Height</Text>
              <Text style={styles.value}>{inputs.H}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Width</Text>
              <Text style={styles.value}>{inputs.W}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Depth</Text>
              <Text style={styles.value}>{inputs.D}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Wood Species</Text>
              <Text style={styles.value}>{woodSpecies.charAt(0).toUpperCase() + woodSpecies.slice(1)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Timber:</Text>
              <Text style={styles.totalValue}>{totalTimber}mm</Text>
            </View>
          </View>

          <TimberPriceCard cutList={cutList} woodSpecies={woodSpecies} />

          <TouchableOpacity style={styles.copyButton} onPress={handleCopy}>
            <Text style={styles.copyButtonText}>Copy to Clipboard</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  if (isPanelDoor) {
    const stileRailParts = sheetParts.filter((p) => p.id.includes("stile") || p.id.includes("rail"));
    const panelParts = sheetParts.filter((p) => p.id.includes("panel"));

    return (
      <SafeAreaView style={styles.container}>
        <ScrollView style={styles.scroll}>
          <Text style={styles.title}>Build Plan</Text>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>DOOR FRAME</Text>
            {renderParts(stileRailParts)}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>PANELS</Text>
            {renderParts(panelParts)}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>SUMMARY</Text>
            <View style={styles.row}>
              <Text>Height</Text>
              <Text style={styles.value}>{inputs.H}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Width</Text>
              <Text style={styles.value}>{inputs.W}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Thickness</Text>
              <Text style={styles.value}>{inputs.D}mm</Text>
            </View>
            <View style={styles.row}>
              <Text>Wood Species</Text>
              <Text style={styles.value}>{woodSpecies.charAt(0).toUpperCase() + woodSpecies.slice(1)}</Text>
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Timber:</Text>
              <Text style={styles.totalValue}>{totalTimber}mm</Text>
            </View>
          </View>

          <TimberPriceCard cutList={cutList} woodSpecies={woodSpecies} />

          <TouchableOpacity style={styles.copyButton} onPress={handleCopy}>
            <Text style={styles.copyButtonText}>Copy to Clipboard</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scroll}>
        <Text style={styles.title}>Build Plan</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>BOX FRAME</Text>
          {renderParts(sheetParts.filter((p) => p.id.startsWith("box")))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>SASHES</Text>
          {renderParts(
            sheetParts.filter(
              (p) => p.id.startsWith("sash") || p.id.startsWith("bead")
            )
          )}
          {renderParts(glassParts)}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Timber:</Text>
            <Text style={styles.totalValue}>{totalTimber}mm</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>GLASS ORDER</Text>
          <View style={styles.glassBox}>
            <Text style={styles.glassDims}>
              {glass.height}mm × {glass.width}mm
            </Text>
            <Text style={styles.glassNote}>{glass.thickness}mm Float Glass</Text>
          </View>
          {glassParts.map((p) => (
            <Text key={p.id} style={styles.glassItem}>
              {p.name}: {p.length} × {p.width}mm
            </Text>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>WEIGHT ANALYSIS</Text>
          <View style={styles.row}>
            <Text>Top Sash</Text>
            <Text style={styles.value}>{weights?.topSashWeight} kg</Text>
          </View>
          <View style={styles.row}>
            <Text>Bottom Sash</Text>
            <Text style={styles.value}>{weights?.bottomSashWeight} kg</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Counterweight/Side</Text>
            <Text style={styles.totalValue}>
              {weights?.counterweightPerSide} kg
            </Text>
          </View>
          {weights && weights.bottomSashWeight > 15 && (
            <View style={styles.warning}>
              <Text style={styles.warningText}>
                ⚠️ Heavy! Ensure pulleys rated for 25kg+
              </Text>
            </View>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>HARDWARE</Text>
          {renderParts(hardwareParts)}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>INPUTS</Text>
          <View style={styles.row}>
            <Text>Opening Height</Text>
            <Text style={styles.value}>{inputs.H}mm</Text>
          </View>
          <View style={styles.row}>
            <Text>Opening Width</Text>
            <Text style={styles.value}>{inputs.W}mm</Text>
          </View>
          <View style={styles.row}>
            <Text>Sash Thickness</Text>
            <Text style={styles.value}>{inputs.timberThickness}mm</Text>
          </View>
          <View style={styles.row}>
            <Text>Lining Thickness</Text>
            <Text style={styles.value}>{inputs.boxLiningThickness}mm</Text>
          </View>
          <View style={styles.row}>
            <Text>Wood Species</Text>
            <Text style={styles.value}>{woodSpecies.charAt(0).toUpperCase() + woodSpecies.slice(1)}</Text>
          </View>
        </View>

        <TimberPriceCard cutList={cutList} woodSpecies={woodSpecies} />

        <TouchableOpacity style={styles.copyButton} onPress={handleCopy}>
          <Text style={styles.copyButtonText}>Copy to Clipboard</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 20 },
  title: { fontSize: 28, fontWeight: "800", marginBottom: 20, color: colors.accent },
  section: {
    marginBottom: 20,
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.textLight,
    marginBottom: 14,
    letterSpacing: 1.5,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  partInfo: { flexDirection: "row", alignItems: "flex-start", flex: 1 },
  partDetails: { flex: 1 },
  qty: { fontWeight: "700", marginRight: 8, color: colors.primaryDark, minWidth: 30 },
  partName: { fontWeight: "600", fontSize: 14, color: colors.text },
  partNote: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  dims: { color: colors.textSecondary, fontSize: 13, fontWeight: "500" },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 2,
    borderTopColor: colors.primary,
  },
  totalLabel: { fontWeight: "700", color: colors.text },
  totalValue: { fontWeight: "800", color: colors.primaryDark },
  glassBox: {
    backgroundColor: colors.backgroundWarm,
    borderRadius: 12,
    padding: 18,
    alignItems: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  glassDims: { fontSize: 22, fontWeight: "800", color: colors.accent },
  glassNote: { color: colors.textSecondary, marginTop: 6, fontSize: 13 },
  glassItem: { fontSize: 13, color: colors.textSecondary, marginTop: 6 },
  value: { fontWeight: "600", color: colors.text },
  warning: { backgroundColor: "#FEF3C7", padding: 14, borderRadius: 10, marginTop: 14, borderWidth: 1, borderColor: colors.warning },
  warningText: { color: "#92400E", fontWeight: "600", fontSize: 13 },
  copyButton: {
    backgroundColor: colors.primary,
    padding: 18,
    borderRadius: 14,
    alignItems: "center",
    marginBottom: 40,
    ...shadows.button,
  },
  copyButtonText: { color: colors.text, fontSize: 17, fontWeight: "700" },
});
