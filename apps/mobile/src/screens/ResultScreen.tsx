import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
} from "react-native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";

import { BuildResult, CutPart, BaseTemplate } from "../types";
import { BoxSashWindow, Bookcase, Cabinet, PanelDoor, PlantationShutter } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";

/** Template ids whose engine template can build a 3D assembly model. */
const MODEL_TEMPLATES = new Set<string>(([new Cabinet(), new BoxSashWindow(), new PlantationShutter(), new Bookcase(), new PanelDoor()] as Template[]).filter((t) => typeof t.model === "function").map((t) => t.id));
import { useTheme } from "../theme";
import { Card, SectionHeader, EmptyState, LoadingState } from "../components/ui";

type Tab = "cut-list" | "glass" | "weights" | "cost";

const TEMPLATE_NAMES: Record<string, string> = {
  "box-sash": "Box Sash Window",
  bookcase: "Bookcase",
  cabinet: "Cabinet",
  "panel-door": "Panel Door",
  "plantation-shutter": "Plantation Shutters",
};

type RootStackParamList = {
  Home: undefined;
  Editor: { template?: BaseTemplate };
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

  const showGlass = !!glass && glass.height > 0 && glass.width > 0;
  const showWeights = (weights?.totalWeight ?? 0) > 0;

  const [activeTab, setActiveTab] = useState<Tab>("cut-list");

  const templateName = TEMPLATE_NAMES[templateId] ?? templateId;

  const solidParts = cutList.filter((p) => p.category === "solid");
  const sheetParts = cutList.filter((p) => p.category === "sheet");
  const glassParts = cutList.filter((p) => p.category === "glass");
  const hardwareParts = cutList.filter((p) => p.category === "hardware");

  const visibleTabs: { id: Tab; label: string }[] = [
    { id: "cut-list", label: "Cut List" },
    ...(showGlass ? [{ id: "glass" as Tab, label: "Glass" }] : []),
    ...(showWeights ? [{ id: "weights" as Tab, label: "Weights" }] : []),
    { id: "cost", label: "Cost" },
  ];

  const renderPartRow = (part: CutPart) => (
    <Card key={part.id} variant="default" style={{ marginBottom: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <View
          style={{
            backgroundColor: colors.neutral[200],
            borderRadius: radii.full,
            minWidth: 28,
            paddingHorizontal: spacing.xs,
            paddingVertical: 2,
            alignItems: "center",
            marginRight: spacing.sm,
          }}
        >
          <Text
            style={{
              fontSize: typography.fontSize.xs,
              color: colors.textSecondary,
              fontWeight: typography.fontWeight.bold,
            }}
          >
            {part.qty}x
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
            style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary }}
          >
            {part.length} × {part.width} × {part.thickness}
          </Text>
        )}
      </View>
    </Card>
  );

  const renderGroup = (title: string, parts: CutPart[]) => {
    if (parts.length === 0) return null;
    return (
      <View key={title} style={{ marginBottom: spacing.md }}>
        <SectionHeader title={title} count={parts.length} />
        {parts.map(renderPartRow)}
      </View>
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.neutral[50] }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          ...shadows.sm,
        }}
      >
        <Text
          style={{
            flex: 1,
            fontSize: typography.fontSize.lg,
            fontWeight: typography.fontWeight.bold,
            color: colors.text,
          }}
        >
          {templateName}
        </Text>
        {has3D && (
          <TouchableOpacity
            onPress={() => navigation.navigate("Model", { templateId, inputs, selects })}
            style={{
              paddingHorizontal: spacing.sm,
              paddingVertical: spacing.xs,
              borderRadius: radii.md,
              backgroundColor: colors.accent,
              marginRight: spacing.sm,
            }}
            activeOpacity={0.75}
          >
            <Text style={{ fontSize: typography.fontSize.sm, color: "#fff", fontWeight: typography.fontWeight.bold }}>
              View in 3D
            </Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={{
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xs,
            borderRadius: radii.md,
            borderWidth: 1,
            borderColor: colors.border,
          }}
          activeOpacity={0.75}
        >
          <Text
            style={{
              fontSize: typography.fontSize.sm,
              color: colors.primary[500],
              fontWeight: typography.fontWeight.medium,
            }}
          >
            Edit
          </Text>
        </TouchableOpacity>
      </View>

      <View
        style={{
          flexDirection: "row",
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        {visibleTabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={{
                flex: 1,
                paddingVertical: spacing.sm,
                alignItems: "center",
                borderBottomWidth: 2,
                borderBottomColor: active ? colors.primary[500] : "transparent",
              }}
              onPress={() => setActiveTab(tab.id)}
              activeOpacity={0.75}
            >
              <Text
                style={{
                  fontSize: typography.fontSize.md,
                  color: active ? colors.primary[500] : colors.textSecondary,
                  fontWeight: active
                    ? typography.fontWeight.semibold
                    : typography.fontWeight.medium,
                }}
              >
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing["2xl"] }}
      >
        {activeTab === "cut-list" &&
          (cutList.length === 0 ? (
            <EmptyState
              title="No cut list generated"
              description="Run a calculation to see your cut list"
            />
          ) : (
            <>
              {renderGroup("Solid", solidParts)}
              {renderGroup("Sheet", sheetParts)}
              {renderGroup("Glass", glassParts)}
              {renderGroup("Hardware", hardwareParts)}
            </>
          ))}

        {activeTab === "glass" && showGlass && glass && (
          <>
            <Card variant="elevated" style={{ marginBottom: spacing.md }}>
              {[
                { label: "Height", value: glass.height },
                { label: "Width", value: glass.width },
                { label: "Thickness", value: glass.thickness },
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
                  <Text
                    style={{
                      fontSize: typography.fontSize.lg,
                      color: colors.textSecondary,
                    }}
                  >
                    {row.label}
                  </Text>
                  <Text
                    style={{
                      fontSize: typography.fontSize.lg,
                      color: colors.text,
                      fontWeight: typography.fontWeight.semibold,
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
              Allow for rebate depth when ordering
            </Text>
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
                <Card key={metric.label} variant="default" style={{ width: "47%" }}>
                  <Text
                    style={{
                      fontSize: typography.fontSize.sm,
                      color: colors.textSecondary,
                      marginBottom: spacing.xs,
                    }}
                  >
                    {metric.label}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "baseline" }}>
                    <Text
                      style={{
                        fontSize: typography.fontSize.xl,
                        fontWeight: typography.fontWeight.bold,
                        color: colors.text,
                      }}
                    >
                      {metric.value.toFixed(2)}
                    </Text>
                    <Text
                      style={{
                        fontSize: typography.fontSize.sm,
                        color: colors.textLight,
                        marginLeft: 4,
                      }}
                    >
                      kg
                    </Text>
                  </View>
                </Card>
              ))}
            </View>
            <View style={{ height: 12, borderRadius: radii.full, backgroundColor: colors.neutral[100], flexDirection: "row", overflow: "hidden" }}>
              <View
                style={{
                  flex: weights.topSashWeight,
                  backgroundColor: colors.primary[300],
                }}
              />
              <View
                style={{
                  flex: weights.bottomSashWeight,
                  backgroundColor: colors.primary[500],
                }}
              />
            </View>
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
          <>
            <LoadingState variant="skeleton-card" />
            <LoadingState variant="skeleton-card" />
            <LoadingState variant="skeleton-card" />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
