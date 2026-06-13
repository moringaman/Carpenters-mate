import React, { useState, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  SafeAreaView,
} from "react-native";
import Svg, { Rect, Line, Text as SvgText } from "react-native-svg";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RouteProp } from "@react-navigation/native";

import {
  calculateCutList,
  calculateGlass,
  calculateSashWeights,
  calculateBookcaseCutList,
  calculateCabinetCutList,
  calculatePanelDoorCutList,
} from "../utils/geometry";
import { BaseTemplate, BuildResult } from "../types";
import { colors, shadows } from "../theme";

type RootStackParamList = {
  Home: undefined;
  Editor: { template: BaseTemplate };
  Result: BuildResult;
};

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, "Editor">;
  route: RouteProp<RootStackParamList, "Editor">;
};

export default function EditorScreen({ navigation, route }: Props) {
  const template = route.params.template;

  const isBookcase = template.id.startsWith("bookcase");
  const isCabinet = template.id.startsWith("cabinet");
  const isPanelDoor = template.id.startsWith("panel");

  const [values, setValues] = useState(
    Object.fromEntries(template.inputs.map((i) => [i.key, i.default]))
  );

  const [selects, setSelects] = useState(
    Object.fromEntries(
      (template.selects || []).map((s) => [s.key, s.default])
    )
  );

  const handleChange = (key: string, val: string) => {
    const num = Number(val);
    if (!isNaN(num)) {
      setValues((prev) => ({ ...prev, [key]: num }));
    }
  };

  const handleSelect = (key: string, val: string) => {
    setSelects((prev) => ({ ...prev, [key]: val }));
  };

  const cutList = useMemo(() => {
    if (isBookcase) {
      return calculateBookcaseCutList(values, selects, template.defaults);
    }
    if (isCabinet) {
      return calculateCabinetCutList(values, selects, template.defaults);
    }
    if (isPanelDoor) {
      return calculatePanelDoorCutList(values, selects, template.defaults);
    }
    return calculateCutList(values, template.defaults);
  }, [values, selects, isBookcase, isCabinet, isPanelDoor, template.defaults]);

  const glass = useMemo(
    () => calculateGlass(values, template.defaults),
    [values, template.defaults]
  );

  const weights = useMemo(() => {
    if (isBookcase || isCabinet || isPanelDoor) {
      return null;
    }
    return calculateSashWeights(
      glass,
      values.timberThickness,
      selects.woodSpecies || "pine"
    );
  }, [glass, values.timberThickness, selects.woodSpecies, isBookcase, isCabinet, isPanelDoor]);

  const handleGenerate = () => {
    navigation.navigate("Result", {
      templateId: template.id,
      inputs: values,
      selects,
      defaults: template.defaults,
      cutList,
      glass,
      weights,
    } as BuildResult);
  };

  const scale = 0.15;
  const frameW = values.W * scale;
  const frameH = values.H * scale;
  const padding = 30;

  const skirtHeight = isBookcase ? (values.skirtHeight || 0) * scale : 0;
  const platformHeight = isBookcase ? (values.platformHeight || 0) * scale : 0;
  const caseHeight = frameH - skirtHeight - platformHeight;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView style={styles.scroll}>
        <Text style={styles.title}>{template.name}</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Dimensions</Text>
          {template.inputs.map((input) => (
            <View key={input.key} style={styles.inputRow}>
              <Text style={styles.label}>
                {input.label} ({input.unit})
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="numeric"
                value={String(values[input.key])}
                onChangeText={(v) => handleChange(input.key, v)}
              />
            </View>
          ))}
        </View>

        {template.selects && template.selects.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Materials</Text>
            {template.selects.map((select) => (
              <View key={select.key} style={styles.inputRow}>
                <Text style={styles.label}>{select.label}</Text>
                <View style={styles.selectRow}>
                  {select.options.map((opt) => (
                    <TouchableOpacity
                      key={opt.value}
                      style={[
                        styles.selectOption,
                        selects[select.key] === opt.value &&
                          styles.selectOptionActive,
                      ]}
                      onPress={() => handleSelect(select.key, opt.value)}
                    >
                      <Text
                        style={[
                          styles.selectText,
                          selects[select.key] === opt.value &&
                            styles.selectTextActive,
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Preview</Text>
          <View style={styles.diagram}>
            <Svg
              width={frameW + padding * 2}
              height={frameH + padding * 2}
              viewBox={`-${padding} -${padding} ${frameW + padding * 2} ${
                frameH + padding * 2
              }`}
            >
              {isBookcase ? (
                <>
                  <Rect
                    x={0}
                    y={platformHeight}
                    width={frameW}
                    height={caseHeight}
                    stroke="#8B4513"
                    strokeWidth={3}
                    fill="none"
                  />
                  <Rect
                    x={0}
                    y={platformHeight + caseHeight - skirtHeight}
                    width={frameW}
                    height={skirtHeight}
                    stroke="#654321"
                    strokeWidth={2}
                    fill="none"
                  />
                  <Line
                    x1={0}
                    y1={platformHeight}
                    x2={frameW}
                    y2={platformHeight}
                    stroke="#333"
                    strokeWidth={2}
                  />
                </>
              ) : (
                <>
                  <Rect
                    x={0}
                    y={0}
                    width={frameW}
                    height={frameH}
                    stroke="#333"
                    strokeWidth={3}
                    fill="none"
                  />
                  <Rect
                    x={(template.defaults?.stileWidth || 50) * scale}
                    y={(template.defaults?.railWidth || 50) * scale}
                    width={
                      frameW - (template.defaults?.stileWidth || 50) * scale * 2
                    }
                    height={
                      frameH - (template.defaults?.railWidth || 50) * scale * 2
                    }
                    stroke="#2563eb"
                    strokeWidth={2}
                    fill="none"
                  />
                  <Line
                    x1={frameW / 2}
                    y1={0}
                    x2={frameW / 2}
                    y2={frameH}
                    stroke="#666"
                    strokeDasharray="5,5"
                  />
                </>
              )}
              <SvgText
                x={frameW / 2}
                y={-5}
                fontSize={12}
                fill="#333"
                textAnchor="middle"
              >
                {values.W}mm
              </SvgText>
              <SvgText
                x={-10}
                y={frameH / 2}
                fontSize={12}
                fill="#333"
                textAnchor="middle"
                rotation={-90}
              >
                {values.H}mm
              </SvgText>
            </Svg>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Calculated Values</Text>
          {isBookcase ? (
            <View style={styles.resultRow}>
              <Text>Parts Generated:</Text>
              <Text style={styles.result}>{cutList.length} items</Text>
            </View>
          ) : (
            <>
              <View style={styles.resultRow}>
                <Text>Glass Size:</Text>
                <Text style={styles.result}>
                  {glass.height}mm x {glass.width}mm
                </Text>
              </View>
              <View style={styles.resultRow}>
                <Text>Total Weight:</Text>
                <Text style={styles.result}>{weights?.totalWeight}kg</Text>
              </View>
            </>
          )}
        </View>

        <TouchableOpacity style={styles.button} onPress={handleGenerate}>
          <Text style={styles.buttonText}>Generate Cut List</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: 20 },
  title: { fontSize: 26, fontWeight: "800", marginBottom: 20, color: colors.accent },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 13, fontWeight: "700", marginBottom: 12, color: colors.textLight, letterSpacing: 1, textTransform: "uppercase" },
  inputRow: { marginBottom: 16 },
  label: { fontSize: 14, color: colors.textSecondary, marginBottom: 6, fontWeight: "500" },
  input: {
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    padding: 14,
    fontSize: 16,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  diagram: {
    alignItems: "center",
    padding: 20,
    backgroundColor: colors.backgroundWarm,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  result: { fontWeight: "700", color: colors.primaryDark },
  selectRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  selectOption: {
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.surface,
  },
  selectOptionActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  selectText: { fontSize: 14, color: colors.text, fontWeight: "500" },
  selectTextActive: { color: colors.text, fontWeight: "700" },
  button: {
    backgroundColor: colors.primary,
    padding: 18,
    borderRadius: 14,
    alignItems: "center",
    marginTop: 8,
    marginBottom: 40,
    ...shadows.button,
  },
  buttonText: { color: colors.text, fontSize: 17, fontWeight: "700", letterSpacing: 0.5 },
});
