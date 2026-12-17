import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  useWindowDimensions,
} from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";

import { BuildResult, CutPart } from "../types";
import { BoxSashWindow, Bookcase, Cabinet, KitchenBaseUnit, PanelDoor, PlantationShutter } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";

/** Template ids whose engine template can build a 3D assembly model. */
const MODEL_TEMPLATES = new Set<string>(([new Cabinet(), new BoxSashWindow(), new PlantationShutter(), new Bookcase(), new PanelDoor(), new KitchenBaseUnit()] as Template[]).filter((t) => typeof t.model === "function").map((t) => t.id));
import { useTheme } from "../theme";
import { Backdrop, Button, Card, SectionHeader, EmptyState, Heading, HatchedProgress, IconButton, PillTabs, Stat } from "../components/ui";
import TimberPriceCard, { useMaterials } from "../components/TimberPriceCard";
import ShoppingListCard from "../components/ShoppingListCard";
import CutListPrintBar, { TickBox } from "../components/CutListPrintBar";
import { useCutSelection } from "../hooks/useCutSelection";

/** mm to one decimal place, as the cut list shows them. */
const fmt = (n: number) => `${Math.round(n * 10) / 10}`;

type Tab = "cut-list" | "shopping" | "glass" | "weights" | "cost";

const TEMPLATE_NAMES: Record<string, string> = {
  "box-sash": "Box Sash Window",
  bookcase: "Bookcase",
  cabinet: "Cabinet",
  "kitchen-base": "Kitchen Base Unit",
  "panel-door": "Panel Door",
  "plantation-shutter": "Plantation Shutters",
};

type RootStackParamList = {
  Home: undefined;
  Result: BuildResult;
  Model: { templateId?: string; inputs?: Record<string, number>; selects?: Record<string, string> } | undefined;
};

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "Result">;
  route: RouteProp<RootStackParamList, "Result">;
};

export default function ResultScreen({ navigation, route }: Props) {
  const { cutList, glass, weights, templateId, inputs, selects } = route.params;
  const has3D = MODEL_TEMPLATES.has(templateId);
  const { colors, spacing, typography, radii, shadows } = useTheme();
  const { width: winW } = useWindowDimensions();
  const wide = winW >= 900;

  const showGlass = !!glass && glass.height > 0 && glass.width > 0;
  const showWeights = (weights?.totalWeight ?? 0) > 0;

  const [activeTab, setActiveTab] = useState<Tab>("cut-list");
  // shared by the Shopping list and Cost tabs so both price the same materials
  const materials = useMaterials(selects?.woodSpecies || "pine");

  const templateName = TEMPLATE_NAMES[templateId] ?? templateId;
  // which parts go on the printed cut list for the timber yard, and how many units
  const selection = useCutSelection(cutList);
  const { units } = selection;

  const solidParts = cutList.filter((p) => p.category === "solid");
  const sheetParts = cutList.filter((p) => p.category === "sheet");
  const glassParts = cutList.filter((p) => p.category === "glass");
  const hardwareParts = cutList.filter((p) => p.category === "hardware");

  const visibleTabs: { id: Tab; label: string }[] = [
    { id: "cut-list", label: "Cut List" },
    { id: "shopping", label: "Shopping List" },
    ...(showGlass ? [{ id: "glass" as Tab, label: "Glass" }] : []),
    ...(showWeights ? [{ id: "weights" as Tab, label: "Weights" }] : []),
    { id: "cost", label: "Cost" },
  ];

  const headerActions = (
    <>
      <Button variant="secondary" size="md" onPress={() => navigation.goBack()}>Edit sizes</Button>
      {has3D && (
        <Button variant="primary" size="md" onPress={() => navigation.navigate("Model", { templateId, inputs, selects })}>
          View in 3D  ↗
        </Button>
      )}
    </>
  );

  const renderPartRow = (part: CutPart) => {
    const on = selection.isSelected(part);
    return (
    <TouchableOpacity
      key={part.id}
      activeOpacity={0.8}
      onPress={() => selection.toggle(part)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`${part.name}: ${on ? "on" : "off"} the printed cut list`}
    >
    <Card variant="default" style={{ marginBottom: spacing.sm, paddingVertical: 14, borderRadius: radii.lg, opacity: on ? 1 : 0.5 }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <TickBox on={on} />
        <View
          style={{
            backgroundColor: colors.peach[200],
            borderRadius: radii.full,
            minWidth: 40,
            paddingHorizontal: spacing.sm,
            paddingVertical: 4,
            alignItems: "center",
            marginRight: spacing.sm,
          }}
        >
          <Text
            style={{
              fontSize: typography.fontSize.sm,
              color: colors.primary[700],
              fontWeight: typography.fontWeight.bold,
            }}
          >
            {part.qty * units}×
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={{
              fontSize: typography.fontSize.md,
              fontWeight: typography.fontWeight.semibold,
              color: colors.text,
            }}
          >
            {part.name}
          </Text>
          {part.spec ? (
            <Text
              style={{
                fontSize: typography.fontSize.sm,
                color: colors.text,
                marginTop: 2,
              }}
            >
              {part.spec}
            </Text>
          ) : null}
          {part.notes ? (
            <Text
              style={{
                fontSize: typography.fontSize.xs,
                color: colors.textSecondary,
                marginTop: 2,
              }}
            >
              {part.notes}
            </Text>
          ) : null}
        </View>
        {part.category !== "hardware" && (
          <Text
            style={{ fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.light, color: colors.text, fontVariant: ["tabular-nums"] }}
          >
            {part.length} × {part.width} × {part.thickness}
          </Text>
        )}
      </View>
    </Card>
    </TouchableOpacity>
    );
  };

  const renderGroup = (title: string, parts: CutPart[]) => {
    if (parts.length === 0) return null;
    return (
      <View key={title} style={{ marginBottom: spacing.md }}>
        <SectionHeader
          title={title}
          count={parts.length}
          action={
            parts.every(selection.isSelected)
              ? { label: "Untick all", onPress: () => selection.setMany(parts, false) }
              : { label: "Tick all", onPress: () => selection.setMany(parts, true) }
          }
        />
        {parts.map(renderPartRow)}
      </View>
    );
  };

  return (
    <Backdrop>
    <SafeAreaView style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: wide ? spacing.xl : spacing.md, paddingTop: (StatusBar.currentHeight ?? 0) + spacing.md, paddingBottom: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.md }}>
          <IconButton icon="←" accessibilityLabel="Back to sizes" onPress={() => navigation.goBack()} />
          <Heading light="Build plan ·" bold={templateName} size={wide ? 34 : 26} style={{ flex: 1 }} />
          {wide && headerActions}
        </View>
        {/* on a phone the actions get their own row so they can't push off the right edge */}
        {!wide && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.md }}>{headerActions}</View>}
        <PillTabs
          tabs={visibleTabs.map((t) => ({ ...t, badge: t.id === "cut-list" ? cutList.length : undefined }))}
          value={activeTab}
          onChange={(id) => setActiveTab(id as Tab)}
        />
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: wide ? spacing.xl : spacing.md, paddingBottom: spacing["2xl"] }}
      >
        {activeTab === "cut-list" &&
          (cutList.length === 0 ? (
            <EmptyState
              title="No cut list generated"
              description="Run a calculation to see your cut list"
            />
          ) : (
            <>
            <CutListPrintBar title={templateName} parts={cutList} selection={selection} species={selects?.woodSpecies} />
            <View style={{ flexDirection: wide ? "row" : "column", gap: spacing.lg, alignItems: "flex-start" }}>
              <View style={{ flex: wide ? 1 : undefined, alignSelf: "stretch" }}>
                {renderGroup("Solid", solidParts)}
              </View>
              {(sheetParts.length > 0 || glassParts.length > 0 || hardwareParts.length > 0) && (
                <View style={{ flex: wide ? 1 : undefined, alignSelf: "stretch" }}>
                  {renderGroup("Sheet", sheetParts)}
                  {renderGroup("Glass", glassParts)}
                  {renderGroup("Hardware", hardwareParts)}
                </View>
              )}
            </View>
            </>
          ))}

        {activeTab === "shopping" && <ShoppingListCard cutList={cutList} title={templateName} materials={materials} />}

        {activeTab === "glass" && showGlass && glass && (
          <>
            <Card variant="elevated" style={{ marginBottom: spacing.md }}>
              {(glass.sizes
                ? [
                    ...glass.sizes.map((z) => ({ label: `${z.qty} × ${z.name}`, value: `${z.height} × ${z.width}` })),
                    { label: "Thickness", value: `${glass.thickness}` },
                  ]
                : [
                    { label: "Height", value: `${glass.height}` },
                    { label: "Width", value: `${glass.width}` },
                    { label: "Thickness", value: `${glass.thickness}` },
                  ]
              ).map((row, i, arr) => (
                <View
                  key={row.label}
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    paddingVertical: spacing.sm,
                    borderBottomWidth: i < arr.length - 1 ? 1 : 0,
                    borderBottomColor: colors.border,
                  }}
                >
                  <Text
                    style={{
                      fontSize: typography.fontSize.lg,
                      color: colors.textSecondary,
                      flexShrink: 1,
                      marginRight: spacing.sm,
                    }}
                  >
                    {row.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: typography.fontSize["2xl"],
                      color: colors.text,
                      fontWeight: typography.fontWeight.light,
                      fontVariant: ["tabular-nums"],
                    }}
                  >
                    {row.value} mm
                  </Text>
                </View>
              ))}
            </Card>
            <Text
              style={{
                fontSize: typography.fontSize.sm,
                color: colors.textSecondary,
                fontStyle: "italic",
                marginTop: spacing.sm,
              }}
            >
              {glass.spec
                ? `${glass.panes ?? 1} × ${glass.spec}. Sizes (height × width) already allow for the rebate and glazing clearance.`
                : "Allow for rebate depth when ordering"}
            </Text>
            {glass.openings && glass.openings.length > 0 && (
              <>
                <Text style={{ fontSize: typography.fontSize.lg, fontWeight: typography.fontWeight.semibold, color: colors.text, marginTop: spacing.lg, marginBottom: spacing.sm }}>
                  Glazing openings (rebate to rebate)
                </Text>
                <Card variant="elevated" style={{ marginBottom: spacing.md }}>
                  {[
                    ...glass.openings.map((o) => ({ label: `${o.qty} × ${o.name}`, value: `${fmt(o.height)} × ${fmt(o.width)}` })),
                    ...(glass.rebate ? [{ label: "Rebate (deep × wide)", value: `${fmt(glass.rebate.depth)} × ${fmt(glass.rebate.width)}` }] : []),
                  ].map((row, i, arr) => (
                    <View
                      key={row.label}
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        paddingVertical: spacing.sm,
                        borderBottomWidth: i < arr.length - 1 ? 1 : 0,
                        borderBottomColor: colors.border,
                      }}
                    >
                      <Text style={{ fontSize: typography.fontSize.lg, color: colors.textSecondary, flexShrink: 1, marginRight: spacing.sm }}>{row.label}</Text>
                      <Text style={{ fontSize: typography.fontSize["2xl"], color: colors.text, fontWeight: typography.fontWeight.light, fontVariant: ["tabular-nums"] }}>
                        {row.value} mm
                      </Text>
                    </View>
                  ))}
                </Card>
                <Text style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary, fontStyle: "italic" }}>
                  {`Check each opening on the made sash before ordering. The glass is cut ${glass.clearance ?? 3} mm smaller each way.`}
                </Text>
              </>
            )}
          </>
        )}

        {activeTab === "weights" && showWeights && weights && (
          <>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: spacing.sm,
                marginBottom: spacing.md,
              }}
            >
              {[
                { label: "Top Sash", value: weights.topSashWeight },
                { label: "Bottom Sash", value: weights.bottomSashWeight },
                { label: "Total Weight", value: weights.totalWeight },
                { label: "Counterweight/Side", value: weights.counterweightPerSide },
              ].map((metric) => (
                <Card key={metric.label} variant="default" style={{ flexGrow: 1, flexBasis: wide ? "22%" : "45%" }}>
                  <Stat label={metric.label} value={metric.value.toFixed(2)} unit="kg" size="lg" />
                </Card>
              ))}
            </View>
            <HatchedProgress
              height={16}
              segments={[{ value: weights.topSashWeight }, { value: weights.bottomSashWeight }]}
            />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                marginTop: spacing.xs,
              }}
            >
              <Text
                style={{
                  fontSize: typography.fontSize.xs,
                  color: colors.textSecondary,
                }}
              >
                Top
              </Text>
              <Text
                style={{
                  fontSize: typography.fontSize.xs,
                  color: colors.textSecondary,
                }}
              >
                Bottom
              </Text>
            </View>
          </>
        )}

        {activeTab === "cost" && (
          <TimberPriceCard cutList={cutList} woodSpecies={selects?.woodSpecies || "pine"} materials={materials} />
        )}
      </ScrollView>
    </SafeAreaView>
    </Backdrop>
  );
}
