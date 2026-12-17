import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, StatusBar, useWindowDimensions } from "react-native";
import { RouteProp, useNavigation } from "@react-navigation/native";
import { BoxSashWindow, Bookcase, Cabinet, KitchenBaseUnit, PanelDoor, PlantationShutter, cutLength, cutListFromModel, stepSettingOut } from "@carpenters-mate/geometry-engine";
import { InputError, validateInputs } from "@carpenters-mate/geometry-engine";
import type { Template } from "@carpenters-mate/geometry-engine";
import type { AssemblyModel, CameraPreset, CutPart, Feature, PartInstance, Vec3 } from "@carpenters-mate/shared-types";
import { partCost, solidMaterialForSpecies } from "@carpenters-mate/pricing-engine";
import type { CostEstimate, PartCost } from "@carpenters-mate/pricing-engine";

import { AssemblyViewer, ViewerHandle, colorFor, explodeOffset } from "../components/model/AssemblyViewer";
import { Slider } from "../components/model/Slider";
import { PlanDrawing } from "../components/model/PlanDrawing";
import { BeforeYouStart, StepGuideDetail, useDetailLevel } from "../components/model/StepGuide";
import { SizeFields } from "../components/SizeFields";
import { useTheme } from "../theme";
import { Gradient, Heading, HatchedProgress, IconButton, PillTabs } from "../components/ui";
import TimberPriceCard, { useMaterials } from "../components/TimberPriceCard";
import ShoppingListCard from "../components/ShoppingListCard";
import CutListPrintBar, { TickBox } from "../components/CutListPrintBar";
import { useCutSelection } from "../hooks/useCutSelection";
import { usePricing } from "../hooks/usePricing";
import { formatPrice } from "../utils/timberCalculator";

const TEMPLATES: Template[] = [new Cabinet(), new BoxSashWindow(), new PlantationShutter(), new Bookcase(), new PanelDoor(), new KitchenBaseUnit()];

/** Louvre slider: 0 = open (blades level) … 1 = closed. */
const MAX_TILT = 80;

export type ModelParams = {
  templateId?: string;
  inputs?: Record<string, number>;
  selects?: Record<string, string>;
  /** Open on the 3D model (default) or the 2D plan. */
  view?: "3d" | "2d";
};

type Props = { route: RouteProp<{ Model: ModelParams | undefined }, "Model"> };

type PanelTab = "parts" | "sizes" | "steps" | "cut" | "shop" | "cost";

/** Tabs that list the whole design rather than one part: tapping a part in the model leaves them for Parts. */
const LIST_TABS: PanelTab[] = ["cut", "shop", "cost"];

/** Below this width the viewport and panel stack vertically (phones, portrait). */
const WIDE_BREAKPOINT = 768;

const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));
const dims = (p: { length: number; width: number; thickness: number }) =>
  `${fmt(p.length)} × ${fmt(p.width)} × ${fmt(p.thickness)}`;

export default function ModelScreen({ route }: Props) {
  const { colors, spacing, typography, radii, shadows, gradients } = useTheme();
  const navigation = useNavigation();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;

  const params = route.params ?? {};
  const template = TEMPLATES.find((t) => t.id === (params.templateId ?? "cabinet")) ?? TEMPLATES[0];

  // Options (layout, frame, species…) can be changed live on this screen.
  const [selects, setSelects] = useState<Record<string, string>>(
    () => ({ ...Object.fromEntries((template.selects ?? []).map((s) => [s.key, s.default])), ...(params.selects ?? {}) }),
  );
  // Sizes can be edited live too: `values` follows the fields, `applied` follows
  // it ~300 ms later (only while every value is in range) and drives the model.
  const [values, setValues] = useState<Record<string, number>>(
    () => ({ ...Object.fromEntries(template.inputs.map((i) => [i.key, i.default])), ...(params.inputs ?? {}) }),
  );
  const [applied, setApplied] = useState(values);
  const rangeErrors = useMemo(
    () => Object.fromEntries(validateInputs(template.inputs, values).map((p) => [p.key, p.message])) as Record<string, string>,
    [template, values],
  );
  useEffect(() => {
    if (Object.keys(rangeErrors).length) return;
    const t = setTimeout(() => setApplied(values), 300);
    return () => clearTimeout(t);
  }, [values, rangeErrors]);

  // A size or option the template rejects keeps the last good model on screen with the reason.
  const lastGood = useRef<AssemblyModel | null>(null);
  const { model, error, errorKey } = useMemo((): { model: AssemblyModel | null; error?: string; errorKey?: string } => {
    if (!template.model) return { model: null };
    try {
      const m = template.model(applied, selects);
      lastGood.current = m;
      return { model: m };
    } catch (e) {
      const key = e instanceof InputError && template.inputs.some((i) => i.key === e.key) ? e.key : "_";
      return { model: lastGood.current, error: (e as Error).message, errorKey: key };
    }
  }, [template, applied, selects]);
  const sizeFieldErrors = useMemo(() => {
    const out = { ...rangeErrors };
    if (error && errorKey && values === applied) out[errorKey] = error;
    return out;
  }, [rangeErrors, error, errorKey, values, applied]);
  const resetSizes = () => {
    const d = Object.fromEntries(template.inputs.map((i) => [i.key, i.default]));
    setValues(d); setApplied(d);
  };

  const viewer = useRef<ViewerHandle>(null);
  const [explode, setExplode] = useState(0);
  const [tilt, setTilt] = useState(0.2);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<PanelTab>("parts");
  /** The design is shown as a 3D model or as a 2D plan; the panel beside it is the same for both. */
  const [view, setView] = useState<"3d" | "2d">(route.params?.view ?? "3d");
  const is2D = view === "2d";
  const [stepIdx, setStepIdx] = useState(0);
  const [level, setLevel] = useDetailLevel();
  const [preset, setPreset] = useState<CameraPreset>("iso");
  const [zoom, setZoom] = useState(100);
  /** Part the camera is framed on ("Zoom to part"); followed as the model explodes. */
  const [framedId, setFramedId] = useState<string | null>(null);
  /** Viewer toggles: dimension lines, and labelled callouts. */
  const [showModelSizes, setShowModelSizes] = useState(false);
  /** In the build steps the setting out is drawn on the parts from the start. */
  const [showStepSizes, setShowStepSizes] = useState(true);
  const [showLabels, setShowLabels] = useState(false);
  /** Where the explode panel sits over the 3D view, so labels keep out from under it. */
  const [panelRect, setPanelRect] = useState<{ x: number; y: number; w: number; h: number } | undefined>();

  // Pricing follows the live model: the same cut list as the Cut list tab, the
  // same materials (and the species select) as the Cost and Shopping tabs.
  const cutList = useMemo<CutPart[]>(() => (model ? cutListFromModel(model) : []), [model]);
  /** Which parts go on the printed cut list, and how many units to make. */
  const cutSelection = useCutSelection(cutList);
  const species = selects.woodSpecies || "pine";
  const materials = useMaterials(species);
  useEffect(() => { materials.setSolid(solidMaterialForSpecies(species)); }, [species]);
  const pricing = usePricing(cutList, materials.sheet, materials.solid);
  /** Everything the Result screen needs (glass, weights…) for the "Full plan" button. */
  const openFullPlan = () => {
    try {
      (navigation as any).navigate("Result", template.build(applied, selects));
    } catch {
      setTab("sizes");
    }
  };

  const steps = model?.steps ?? [];
  useEffect(() => { if (stepIdx > 0 && stepIdx >= steps.length) setStepIdx(Math.max(0, steps.length - 1)); }, [steps.length]);
  const inSteps = tab === "steps" && steps.length > 0;
  const showSizes = inSteps ? showStepSizes : showModelSizes;
  const setShowSizes = (on: boolean) => (inSteps ? setShowStepSizes(on) : setShowModelSizes(on));
  const step = inSteps ? steps[stepIdx] : undefined;

  const goPreset = (p: CameraPreset, focus?: Vec3) => { setPreset(p); setFramedId(null); viewer.current?.setPreset(p, focus); };
  /** "id" frames a part; "id#n" frames feature n of that part. */
  const frameTarget = (target: string, keepDistance?: boolean) => {
    const [id, f] = target.split("#");
    if (f !== undefined) viewer.current?.frameFeature(id, Number(f), { keepDistance });
    else viewer.current?.frameParts([id], { keepDistance });
  };
  const zoomTo = (target: string) => { setFramedId(target); frameTarget(target); };
  // A close-up follows its part as the model explodes: shift the focus by the
  // explode offset of the step part nearest to it.
  const twoStage = useMemo(() => !!model?.parts.some((p) => p.explode2), [model]);
  const stepFocus = (): Vec3 | undefined => {
    if (!step?.focus || !model) return step?.focus;
    const f = step.focus;
    const ids = new Set([...step.adds, ...step.joints.flatMap((jid) => model.joints.find((j) => j.id === jid)?.parts ?? [])]);
    const candidates = model.parts.filter((p) => ids.size === 0 || ids.has(p.id));
    const near = candidates.reduce((a, b) =>
      Math.hypot(...b.position.map((v, i) => v - f[i])) < Math.hypot(...a.position.map((v, i) => v - f[i])) ? b : a);
    const o = explodeOffset(near, explode, twoStage);
    return [f[0] + o[0], f[1] + o[1], f[2] + o[2]];
  };
  // a step with setting out is framed on the parts that carry it, close enough to read the measurements
  const setOutIds = () => (showSizes && model && step ? stepSettingOut(model, step).parts.map((p) => p.partId) : []);
  useEffect(() => {
    if (view !== "3d") return;
    // back from the 2D plan the viewer starts afresh: put the camera where the buttons say it is
    if (!step) { viewer.current?.setPreset(preset); return; }
    goPreset(step.camera, stepFocus());
    const ids = setOutIds();
    // lifted clear of the Explode panel along the bottom of the view
    if (ids.length) viewer.current?.frameParts(ids, { lift: 0.25 });
  }, [step?.n, showSizes, view]);
  useEffect(() => {
    if (framedId) frameTarget(framedId, true);
    else if (setOutIds().length) viewer.current?.frameParts(setOutIds(), { keepDistance: true, lift: 0.25 });
    else if (step?.focus) viewer.current?.setPreset(step.camera, stepFocus());
  }, [explode]);

  // Step visibility: earlier steps faded, current step highlighted, later hidden.
  const { highlightIds, fadedIds, hiddenIds } = useMemo(() => {
    if (!step || !model) return { highlightIds: undefined, fadedIds: undefined, hiddenIds: undefined };
    const earlier = new Set(steps.slice(0, stepIdx).flatMap((s) => s.adds));
    const current = new Set(step.adds);
    // A step that only joins parts (adds none) highlights the parts its joints connect.
    if (current.size === 0) {
      step.joints.forEach((jid) => model.joints.find((j) => j.id === jid)?.parts.forEach((p) => current.add(p)));
    }
    const hidden = new Set(model.parts.map((p) => p.id).filter((id) => !earlier.has(id) && !current.has(id)));
    current.forEach((id) => earlier.delete(id));
    return { highlightIds: current, fadedIds: earlier, hiddenIds: hidden };
  }, [step, stepIdx, model]);

  // The model's own measurements and labels; a build step shows its own sizes instead.
  const annotations = useMemo(() => {
    const a = model?.annotations;
    if (!a || inSteps || (!showSizes && !showLabels)) return null;
    return { dimensions: showSizes ? a.dimensions : [], callouts: showLabels ? a.callouts : [] };
  }, [model, inSteps, showSizes, showLabels]);

  /** Where each joint and cut goes on this step's parts, for marking out. */
  const setOut = useMemo(() => (model && step ? stepSettingOut(model, step) : null), [model, step]);
  const stepDimensions = useMemo(
    () => (step ? [...step.dimensions, ...(showSizes && setOut ? setOut.dimensions : [])] : undefined),
    [step, setOut, showSizes],
  );

  const selected = model?.parts.find((p) => p.id === selectedId) ?? null;
  const panelScroll = useRef<ScrollView>(null);
  const onSelect = (id: string | null) => {
    setSelectedId(id);
    // the part's size and price sit at the top of the Parts tab
    if (id) panelScroll.current?.scrollTo({ y: 0, animated: true });
    if (id && LIST_TABS.includes(tab)) setTab("parts");
  };

  if (!model) {
    return (
      <View style={[styles.fill, { alignItems: "center", justifyContent: "center", backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary, fontSize: typography.fontSize.lg }}>
          {error ? `Can't build this ${template.name.toLowerCase()}: ${error}` : `3D model is not available for ${template.name} yet.`}
        </Text>
        {error && (
          <TouchableOpacity
            onPress={() => { setSelects(Object.fromEntries((template.selects ?? []).map((s) => [s.key, s.default]))); resetSizes(); }}
            style={{ marginTop: spacing.md, padding: spacing.md, borderRadius: radii.md, backgroundColor: colors.accent }}
          >
            <Text style={{ color: "#fff", fontWeight: "700" }}>Reset options and sizes</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  const chip = (label: string, active: boolean, onPress: () => void, key?: string) => (
    <TouchableOpacity
      key={key ?? label}
      onPress={onPress}
      style={{
        paddingHorizontal: spacing.md, paddingVertical: 9, borderRadius: radii.full,
        backgroundColor: active ? colors.primary[500] : colors.glassStrong,
        borderWidth: 1, borderColor: active ? colors.primary[500] : colors.glassBorder, marginRight: spacing.xs,
        ...(active ? shadows.button : shadows.sm),
      }}
    >
      <Text style={{ color: active ? "#fff" : colors.text, fontWeight: active ? "700" : "600", fontSize: typography.fontSize.sm }}>{label}</Text>
    </TouchableOpacity>
  );

  // ── Viewport ────────────────────────────────────────────────────────────
  const viewport = (
    <View style={[wide ? { flex: 0.66 } : { height: Math.max(320, height * 0.5) }, { margin: spacing.md, marginRight: wide ? 0 : spacing.md, borderRadius: radii.xl, overflow: "hidden", borderWidth: 1, borderColor: colors.glassBorder, ...shadows.md }]}>
      {is2D ? (
        // below the toolbar, which floats over the top of the view
        <View style={[styles.fill, { paddingTop: 96 }]}>
          <View style={styles.fill}>
            <PlanDrawing model={model} selectedId={selectedId} onSelect={onSelect} highlightIds={highlightIds} fadedIds={fadedIds} hiddenIds={hiddenIds} />
          </View>
        </View>
      ) : (
      <View style={styles.fill}>
        <AssemblyViewer
          ref={viewer}
          model={model}
          explode={explode}
          selectedId={selectedId}
          highlightIds={highlightIds}
          fadedIds={fadedIds}
          hiddenIds={hiddenIds}
          dimensions={stepDimensions}
          annotations={annotations}
          measureSelected={showSizes && !inSteps}
          blocked={panelRect}
          onSelect={onSelect}
          tiltAngle={tilt * MAX_TILT}
          onZoomChange={setZoom}
        />
      </View>
      )}
      {/* Zoom controls: big targets for a tablet */}
      {!is2D && <View pointerEvents="box-none" style={[styles.zoomCol, { top: spacing.md, right: spacing.md }]}>
        <ZoomButton label="+" onPress={() => viewer.current?.zoomBy(1.5)} accessibilityLabel="Zoom in" />
        <ZoomButton label="−" onPress={() => viewer.current?.zoomBy(1 / 1.5)} accessibilityLabel="Zoom out" />
        <ZoomButton label="Fit" small onPress={() => { setFramedId(null); viewer.current?.fit(); }} accessibilityLabel="Fit the whole model" />
        <View style={[styles.zoomBadge, { borderRadius: radii.full, ...shadows.sm }]}>
          <Text style={{ fontWeight: "700", color: colors.text, fontVariant: ["tabular-nums"], fontSize: 13 }}>
            {zoom >= 1000 ? `${(zoom / 100).toFixed(0)}×` : `${zoom}%`}
          </Text>
        </View>
      </View>}
      {/* Overlay toolbar */}
      <View pointerEvents="box-none" style={[styles.overlayTop, { padding: spacing.md }]}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <IconButton icon="←" accessibilityLabel="Back" onPress={() => navigation.goBack()} />
        <PillTabs
          size="sm"
          tabs={[{ id: "3d", label: "3D" }, { id: "2d", label: "2D plan" }] as { id: "3d" | "2d"; label: string }[]}
          value={view}
          onChange={(v) => setView(v as "3d" | "2d")}
          style={{ backgroundColor: colors.glassStrong }}
        />
        {!is2D && <PillTabs
          size="sm"
          tabs={(["front", "back", "top", "iso"] as CameraPreset[]).map((p) => ({ id: p, label: p[0].toUpperCase() + p.slice(1) }))}
          value={preset as CameraPreset}
          onChange={(p) => goPreset(p)}
          style={{ backgroundColor: "rgba(255,255,255,0.55)" }}
        />}
        <CostChip estimate={pricing.estimate} loading={pricing.isLoading} active={tab === "cost"} onPress={() => setTab("cost")} />
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: typography.fontSize.xs, marginTop: 8, marginLeft: 6 }}>
          {is2D ? "Front and side (front of the work on the left), to scale, in mm · tap a part for its sizes" : "Drag to orbit · pinch or double-tap to zoom · two fingers to pan · tap a part"}
        </Text>
      </View>
      {!is2D && <View onLayout={(e) => { const l = e.nativeEvent.layout; setPanelRect({ x: l.x, y: l.y, w: l.width, h: l.height }); }} style={[styles.overlayBottom, { margin: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg, borderRadius: radii.xl, backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, ...shadows.md }]}>
        {(model.annotations || inSteps) && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginBottom: spacing.sm }}>
            <ToggleChip label="Measurements" icon="↔" on={showSizes} onPress={() => setShowSizes(!showSizes)} />
            {model.annotations && !inSteps && <ToggleChip label="Labels" icon="◉" on={showLabels} onPress={() => setShowLabels(!showLabels)} />}
          </View>
        )}
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
          <Text style={{ fontWeight: "700", color: colors.textSecondary, fontSize: typography.fontSize.sm }}>Explode</Text>
          <Text style={{ color: colors.text, fontWeight: "300", fontSize: 30, lineHeight: 34, fontVariant: ["tabular-nums"] }}>{Math.round(explode * 100)}<Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}> %</Text></Text>
        </View>
        <Slider value={explode} onChange={setExplode} color={colors.primary[500]} trackColor={colors.peach[200]} />
        {model.parts.some((p) => p.tilt) && (
          <>
            <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: spacing.sm }}>
              <Text style={{ fontWeight: "700", color: colors.textSecondary, fontSize: typography.fontSize.sm }}>Louvres</Text>
              <Text style={{ color: colors.text, fontWeight: "600" }}>{tilt < 0.05 ? "Open" : tilt > 0.95 ? "Closed" : `${Math.round(tilt * MAX_TILT)}°`}</Text>
            </View>
            <Slider value={tilt} onChange={setTilt} color={colors.amber[500]} trackColor={colors.peach[200]} />
          </>
        )}
      </View>}
    </View>
  );

  // ── Right-hand panel ────────────────────────────────────────────────────
  const optionsBlock = (template.selects ?? []).length > 0 && (
    <View style={{ marginBottom: spacing.md }}>
      {(template.selects ?? []).map((sel) => (
        <View key={sel.key} style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", marginBottom: 6 }}>
          <Text style={{ width: 110, color: colors.textSecondary, fontWeight: "600" }}>{sel.label}</Text>
          {sel.options.map((o) => chip(o.label, selects[sel.key] === o.value, () => {
            setSelects({ ...selects, [sel.key]: o.value });
            setSelectedId(null);
            setStepIdx(0);
          }, `${sel.key}-${o.value}`))}
        </View>
      ))}
    </View>
  );

  const partsTab = (
    <>
      {selected ? (
        <PartDetail
          part={selected}
          model={model}
          onZoom={zoomTo}
          framed={framedId}
          price={pricing.estimate ? partCost(pricing.estimate, partPiece(selected)) : undefined}
          pricingLoading={pricing.isLoading}
          onOpenCost={() => setTab("cost")}
        />
      ) : (
        <Text style={{ color: colors.textSecondary, marginBottom: spacing.md }}>Tap a part in the model or the list to see its size and price.</Text>
      )}
      {optionsBlock}
      {groupParts(model.parts).map(([group, parts]) => (
        <View key={group} style={{ marginBottom: spacing.md }}>
          <Text style={styles.groupTitle}>{group.replace("-", " ")}</Text>
          {parts.map((p) => (
            <TouchableOpacity
              key={p.id}
              onPress={() => onSelect(p.id === selectedId ? null : p.id)}
              style={[styles.row, { backgroundColor: p.id === selectedId ? colors.primary[100] : colors.glass, borderColor: p.id === selectedId ? colors.primary[300] : colors.glassBorder }]}
            >
              <View style={[styles.swatch, { backgroundColor: colorFor(p.material) }]} />
              <Text style={{ flex: 1, color: colors.text, fontWeight: "600" }}>{p.name}</Text>
              <Text style={{ color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{dims(p.size)}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ))}
    </>
  );

  const sizesTab = (
    <>
      <Text style={{ color: colors.textSecondary, marginBottom: spacing.md }}>
        Change a size and the model and cut list rebuild as you type.
      </Text>
      <SizeFields
        template={template}
        values={values}
        errors={sizeFieldErrors}
        compact
        columns={wide ? 2 : 1}
        onChange={(k, v) => setValues((prev) => ({ ...prev, [k]: v }))}
      />
      {(Object.keys(rangeErrors).length > 0 || error) && (
        <Text style={{ color: colors.textSecondary, marginTop: spacing.sm, fontSize: typography.fontSize.xs }}>
          Showing the last model that worked until the sizes are fixed.
        </Text>
      )}
      <TouchableOpacity
        onPress={resetSizes}
        style={{ alignSelf: "flex-start", marginTop: spacing.md, paddingVertical: 12, paddingHorizontal: spacing.md, borderRadius: radii.full, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassStrong }}
      >
        <Text style={{ fontWeight: "700", color: colors.text }}>Reset all sizes</Text>
      </TouchableOpacity>
    </>
  );

  const beginner = level === "beginner" && !!step?.guide;
  const stepParts = step && step.adds.length > 0 && (
    <Section title="Parts added">
      {step.adds.length > 12 && (
        <Text style={styles.li}>• {summarise(step.adds.map((id) => model.parts.find((x) => x.id === id)!.specName ?? model.parts.find((x) => x.id === id)!.name))}</Text>
      )}
      {step.adds.length <= 12 && step.adds.map((id) => {
        const p = model.parts.find((x) => x.id === id)!;
        return <Text key={id} style={styles.li}>• {p.name}  <Text style={{ color: colors.textSecondary }}>{dims(p.size)}</Text></Text>;
      })}
    </Section>
  );
  const stepJoints = step && step.joints.length > 0 && (
    <Section title="Joints">
      {step.joints.length > 8 && (
        <Text style={styles.li}>• {summarise(step.joints.map((jid) => model.joints.find((x) => x.id === jid)!.type.replace("-", " ")))}</Text>
      )}
      {step.joints.length <= 8 && step.joints.map((jid) => {
        const j = model.joints.find((x) => x.id === jid)!;
        const names = j.parts.map((pid) => model.parts.find((p) => p.id === pid)?.name ?? pid);
        return <Text key={jid} style={styles.li}>• {j.type.replace("-", " ")}: {names.join(" → ")}</Text>;
      })}
    </Section>
  );
  const stepDims = step && step.dimensions.length > 0 && (
    <Section title={beginner ? "Sizes to check" : "Check"}>
      {step.dimensions.map((d, i) => <Text key={i} style={styles.li}>• {d.label} mm</Text>)}
    </Section>
  );
  const stepSetOut = setOut && setOut.parts.length > 0 && (
    <Section title="Setting out">
      <Text style={[styles.li, { color: colors.textSecondary }]}>
        Measured from the ends, edges and faces as you see them in the model.{showSizes ? "" : " Turn on Measurements to see them on the parts."}
      </Text>
      {setOut.parts.map((p) => (
        <View key={p.partId} style={{ marginTop: 6 }}>
          <Text style={{ fontWeight: "700", color: colors.text, marginBottom: 2 }}>
            {p.name}{p.qty > 1 ? ` ×${p.qty}` : ""}
            {p.mirrored ? <Text style={{ fontWeight: "500", color: colors.textSecondary }}>  (made as a handed pair: mirror the other)</Text> : null}
          </Text>
          {p.lines.map((l, i) => <Text key={i} style={styles.li}>• {l}</Text>)}
        </View>
      ))}
    </Section>
  );
  const stepTools = step && (
    <Section title={beginner ? "You will need" : "Tools"}>
      <Text style={styles.li}>{step.tools.join(" · ")}</Text>
    </Section>
  );
  const stepsTab = step && (
    <>
      <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <Text style={{ color: colors.textSecondary, fontWeight: "600" }}>Step {step.n} of {steps.length}</Text>
        <Text style={{ color: colors.text, fontWeight: "300", fontSize: 30, lineHeight: 34, fontVariant: ["tabular-nums"] }}>{Math.round((step.n / steps.length) * 100)}<Text style={{ fontSize: 13, fontWeight: "600", color: colors.textSecondary }}> %</Text></Text>
      </View>
      <HatchedProgress value={step.n / steps.length} height={12} style={{ marginTop: 6, marginBottom: 4 }} />
      <Text style={{ fontSize: typography.fontSize.xl, fontWeight: "800", fontStyle: "italic", color: colors.text, marginVertical: spacing.xs }}>{step.title}</Text>
      <View style={{ flexDirection: "row", marginVertical: spacing.sm }}>
        <NavButton label="‹ Previous" disabled={stepIdx === 0} onPress={() => setStepIdx(stepIdx - 1)} />
        <View style={{ width: spacing.sm }} />
        <NavButton label="Next ›" primary disabled={stepIdx === steps.length - 1} onPress={() => setStepIdx(stepIdx + 1)} />
      </View>
      <PillTabs
        size="sm"
        tabs={[{ id: "beginner", label: "Step by step" }, { id: "expert", label: "Summary" }] as { id: "beginner" | "expert"; label: string }[]}
        value={level}
        onChange={setLevel}
      />
      {beginner && stepIdx === 0 && !!model.beforeYouStart?.length && <BeforeYouStart items={model.beforeYouStart} />}
      {beginner ? (
        <>
          <StepGuideDetail step={step} top={<>{stepTools}{stepParts}</>} settingOut={stepSetOut} dimensions={stepDims} />
          {stepJoints}
        </>
      ) : (
        <>
          {stepParts}
          {stepSetOut}
          {stepJoints}
          {stepDims}
          {stepTools}
          {step.tip && (
            <View style={{ backgroundColor: colors.peach[100], padding: spacing.md, borderRadius: radii.lg, marginTop: spacing.sm, borderWidth: 1, borderColor: colors.peach[200] }}>
              <Text style={{ color: colors.text, lineHeight: 20 }}><Text style={{ fontWeight: "800", color: colors.primary[700] }}>Tip  </Text>{step.tip}</Text>
            </View>
          )}
        </>
      )}
    </>
  );

  const cut = cutList;
  const cutTab = (
    <>
      <CutListPrintBar
        compact
        title={template.name}
        parts={cut}
        selection={cutSelection}
        species={selects.woodSpecies}
        subtitle={`${model.overall.width} W × ${model.overall.height} H × ${model.overall.depth} D mm`}
      />
      {cut.map((c) => {
        const pc = pricing.estimate ? partCost(pricing.estimate, c) : null;
        const on = cutSelection.isSelected(c);
        return (
          <TouchableOpacity
            key={c.id}
            activeOpacity={0.8}
            onPress={() => cutSelection.toggle(c)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${c.name}: ${on ? "on" : "off"} the printed cut list`}
            style={[styles.row, { borderColor: colors.glassBorder, backgroundColor: colors.glass, opacity: on ? 1 : 0.5 }]}
          >
            <TickBox on={on} />
            <Text style={{ width: 34, fontWeight: "800", color: colors.accent }}>{c.qty * cutSelection.units}×</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "600" }}>{c.name}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: typography.fontSize.xs }}>{c.category}</Text>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              <Text style={{ color: colors.text, fontVariant: ["tabular-nums"] }}>{dims(c)}</Text>
              {pc && <Text style={{ color: colors.primary[600], fontSize: typography.fontSize.xs, fontWeight: "700", fontVariant: ["tabular-nums"] }}>≈ {formatPrice(pc.each * c.qty * cutSelection.units)}</Text>}
            </View>
          </TouchableOpacity>
        );
      })}
      <Text style={{ color: colors.textLight, marginTop: spacing.sm, fontSize: typography.fontSize.xs }}>
        Length × width × thickness, mm. Prices are each line's share of the stock bought; see Cost for the full breakdown.
      </Text>
    </>
  );

  const shopTab = <ShoppingListCard cutList={cutList} title={template.name} materials={materials} embedded />;
  const costTab = (
    <>
      <TimberPriceCard cutList={cutList} woodSpecies={species} materials={materials} embedded />
      <FullPlanLink onPress={openFullPlan} />
    </>
  );

  const panel = (
    <View style={[wide ? { flex: 0.34 } : { flex: 1 }, { margin: spacing.md, borderRadius: radii.xl, overflow: "hidden", backgroundColor: colors.glass, borderWidth: 1, borderColor: colors.glassBorder, ...shadows.card }]}>
      <View style={{ padding: spacing.lg, paddingBottom: spacing.sm }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Heading light="Build plan ·" bold={template.name} size={typography.fontSize["2xl"]} />
            <Text style={{ color: colors.textSecondary, marginTop: 4 }}>
              {model.overall.width} W × {model.overall.height} H × {model.overall.depth} D mm · {model.parts.length} parts
            </Text>
          </View>
          <TouchableOpacity
            onPress={openFullPlan}
            accessibilityRole="button"
            accessibilityLabel="Open the full build plan: cut list, shopping list, glass, weights and cost"
            style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: radii.full, borderWidth: 1, borderColor: colors.glassBorder, backgroundColor: colors.glassStrong, ...shadows.sm }}
          >
            <Text style={{ fontWeight: "700", color: colors.text }}>Full plan ↗</Text>
          </TouchableOpacity>
        </View>
        {error && tab !== "sizes" && (
          <TouchableOpacity onPress={() => setTab(errorKey === "_" ? "parts" : "sizes")} style={{ marginTop: spacing.sm, padding: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.lg, backgroundColor: colors.error.light }}>
            <Text style={{ color: colors.error.DEFAULT, fontWeight: "600" }}>{error} · showing the last model that worked</Text>
          </TouchableOpacity>
        )}
        <PillTabs
          stretch
          size="sm"
          style={{ marginTop: spacing.md }}
          tabs={[
            { id: "parts", label: "Parts" }, { id: "sizes", label: "Sizes" }, { id: "steps", label: "Steps" },
            { id: "cut", label: "Cuts" }, { id: "shop", label: "Shopping" }, { id: "cost", label: "Cost" },
          ] as { id: PanelTab; label: string }[]}
          value={tab}
          onChange={(id) => { setTab(id); if (id === "steps") setSelectedId(null); }}
        />
      </View>
      <ScrollView ref={panelScroll} key={tab} contentContainerStyle={{ padding: spacing.lg, paddingTop: spacing.xs }} keyboardShouldPersistTaps="handled">
        {tab === "parts" && partsTab}
        {tab === "sizes" && sizesTab}
        {tab === "steps" && stepsTab}
        {tab === "cut" && cutTab}
        {tab === "shop" && shopTab}
        {tab === "cost" && costTab}
      </ScrollView>
    </View>
  );

  return (
    <View style={[styles.fill, { flexDirection: wide ? "row" : "column", backgroundColor: colors.background, paddingTop: StatusBar.currentHeight ?? 0 }]}>
      <Gradient colors={gradients.backdrop} locations={[0, 0.55, 0.85, 1]} style={StyleSheet.absoluteFill} />
      {viewport}
      {panel}
    </View>
  );
}

const FACE_LABEL: Record<string, string> = { "end-left": "left end", "end-right": "right end", "edge-top": "top edge", "edge-bottom": "bottom edge", face: "face", back: "back" };

/** "tenon left end", numbered when a part has several alike ("mortise bottom edge 2"). */
function featureLabel(f: Feature, all: Feature[], idx: number): string {
  const kind = (x: Feature) => (x.type === "hole" && x.note ? x.note.toLowerCase() : x.type);
  const base = `${kind(f)} ${FACE_LABEL[f.face] ?? f.face}`;
  const same = all.filter((x) => kind(x) === kind(f) && x.face === f.face);
  return same.length > 1 ? `${base} ${same.indexOf(f) + 1}` : base;
}

/** ["tenon", "tenon", "rebate"] → "tenon ×2, rebate" */
function summarise(items: string[]): string {
  const counts = new Map<string, number>();
  items.forEach((i) => counts.set(i, (counts.get(i) ?? 0) + 1));
  return [...counts].map(([k, n]) => (n > 1 ? `${k} ×${n}` : k)).join(", ");
}

function groupParts(parts: PartInstance[]): [string, PartInstance[]][] {
  const m = new Map<string, PartInstance[]>();
  parts.forEach((p) => m.set(p.group, [...(m.get(p.group) ?? []), p]));
  return [...m.entries()];
}

/** One piece of a part as the cut list and cost estimate see it (cut length includes tenons and horns). */
function partPiece(p: PartInstance) {
  return { name: p.specName ?? p.name, length: cutLength(p), width: p.size.width, thickness: p.size.thickness };
}

type PartDetailProps = {
  part: PartInstance;
  model: AssemblyModel;
  onZoom: (target: string) => void;
  framed: string | null;
  /** undefined while prices load; null when this part isn't priced. */
  price?: PartCost | null;
  pricingLoading?: boolean;
  onOpenCost: () => void;
};

function PartDetail({ part, model, onZoom, framed, price, pricingLoading, onOpenCost }: PartDetailProps) {
  const { colors, spacing, radii, typography, shadows } = useTheme();
  const joints = model.joints.filter((j) => j.parts.includes(part.id));
  // tenons, horns, mortises and dowel / pocket holes get their own close-up buttons (pin holes are too many to list)
  const jointFeatures = part.features.map((f, i) => ({ f, i })).filter(({ f }) => f.type === "tenon" || f.type === "horn" || f.type === "mortise" || /^(Dowel|Pocket hole)/.test(f.note ?? "")).slice(0, 6);
  return (
    <View style={{ backgroundColor: colors.glassStrong, borderRadius: radii.lg, padding: spacing.md, marginBottom: spacing.md, borderWidth: 1.5, borderColor: colors.primary[300], ...shadows.card }}>
      <Text style={{ fontSize: typography.fontSize.xl, fontWeight: "800", color: colors.text }}>{part.name}</Text>
      <Text style={{ fontSize: typography.fontSize["2xl"], fontWeight: "300", color: colors.primary[600], marginVertical: 4, fontVariant: ["tabular-nums"] }}>
        {dims(part.size)} <Text style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary }}>mm</Text>
      </Text>
      <Text style={{ color: colors.textSecondary }}>L × W × T · {part.material} · {part.category}</Text>
      {part.notes ? <Text style={{ color: colors.text, marginTop: spacing.xs }}>{part.notes}</Text> : null}
      {cutLength(part) !== part.size.length && (
        <Text style={{ color: colors.text, marginTop: spacing.xs, fontWeight: "600" }}>
          Cut length {fmt(cutLength(part))} mm (includes {part.features.filter((f) => f.type === "tenon" || f.type === "horn").map((f) => f.type).join(" + ")})
        </Text>
      )}
      {part.features.length > 0 && (
        <Text style={{ color: colors.textSecondary, marginTop: spacing.xs }}>
          Features: {summarise(part.features.map((f) => f.type))}
        </Text>
      )}
      {joints.length > 0 && (
        <Text style={{ color: colors.textSecondary, marginTop: spacing.xs }}>
          Joints: {summarise(joints.map((j) => j.type.replace("-", " ")))}
        </Text>
      )}
      <TouchableOpacity
        onPress={onOpenCost}
        accessibilityRole="button"
        accessibilityLabel="Open the cost breakdown"
        style={{ flexDirection: "row", alignItems: "center", marginTop: spacing.sm, padding: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radii.lg, backgroundColor: colors.peach[50], borderWidth: 1, borderColor: colors.peach[200] }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.textSecondary, fontWeight: "600", fontSize: typography.fontSize.xs }}>
            {price ? "PRICE, EACH" : "PRICE"}
          </Text>
          {price ? (
            <>
              <Text style={{ color: colors.text, fontSize: typography.fontSize.xl, fontWeight: "300", fontVariant: ["tabular-nums"] }}>≈ {formatPrice(price.each)}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: typography.fontSize.xs }}>{price.basis}</Text>
            </>
          ) : (
            <Text style={{ color: colors.textSecondary, marginTop: 2 }}>
              {pricingLoading || price === undefined ? "Loading prices…" : part.category === "hardware" ? "Hardware is priced in the Cost tab" : "Not priced: see the Cost tab"}
            </Text>
          )}
        </View>
        <Text style={{ color: colors.primary[700], fontWeight: "700" }}>Cost ›</Text>
      </TouchableOpacity>
      <TouchableOpacity
        onPress={() => onZoom(part.id)}
        accessibilityLabel={`Zoom to ${part.name}`}
        style={{ marginTop: spacing.md, paddingVertical: 14, borderRadius: radii.full, alignItems: "center", backgroundColor: framed === part.id ? colors.primary[700] : colors.primary[500], ...shadows.button }}
      >
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 16 }}>{framed === part.id ? "⌖ Zoomed to part" : "⌖ Zoom to part"}</Text>
      </TouchableOpacity>
      {jointFeatures.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: spacing.sm, gap: spacing.xs }}>
          {jointFeatures.map(({ f, i }) => {
            const t = `${part.id}#${i}`;
            const on = framed === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => onZoom(t)}
                style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: radii.full, borderWidth: 1.5, borderColor: on ? colors.primary[400] : colors.peach[200], backgroundColor: on ? colors.primary[100] : colors.glassStrong }}
              >
                <Text style={{ color: colors.primary[700], fontWeight: "700" }}>⌖ {featureLabel(f, jointFeatures.map((x) => x.f), i)}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
}

/** Estimated total in the 3D toolbar; opens the Cost tab. */
function CostChip({ estimate, loading, active, onPress }: { estimate: CostEstimate | null; loading: boolean; active: boolean; onPress: () => void }) {
  const { colors, radii, shadows } = useTheme();
  const label = loading || !estimate ? "…" : estimate.total > 0 ? `≈ ${formatPrice(estimate.total)}` : "";
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={estimate && estimate.total > 0 ? `Estimated cost ${formatPrice(estimate.total)}. Open the cost breakdown` : "Open the cost breakdown"}
      style={{
        flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10, paddingHorizontal: 16, borderRadius: radii.full,
        backgroundColor: active ? colors.primary[500] : "rgba(255,255,255,0.85)", borderWidth: 1, borderColor: active ? colors.primary[500] : colors.glassBorder,
        ...(active ? shadows.button : shadows.sm),
      }}
    >
      {label ? <Text style={{ fontWeight: "800", fontSize: 15, color: active ? "#fff" : colors.text, fontVariant: ["tabular-nums"] }}>{label}</Text> : null}
      <Text style={{ fontWeight: "700", fontSize: 13, color: active ? "#fff" : colors.primary[700] }}>Cost ›</Text>
    </TouchableOpacity>
  );
}

function FullPlanLink({ onPress }: { onPress: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <TouchableOpacity onPress={onPress} accessibilityRole="button" style={{ alignSelf: "flex-start", marginBottom: spacing.lg }}>
      <Text style={{ color: colors.primary[700], fontWeight: "700" }}>Open the full build plan (glass, weights, cost) ↗</Text>
    </TouchableOpacity>
  );
}

/** An on/off chip for the viewer's overlays. */
function ToggleChip({ label, icon, on, onPress }: { label: string; icon: string; on: boolean; onPress: () => void }) {
  const { colors, radii, shadows, typography } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
      accessibilityLabel={`Show ${label.toLowerCase()}`}
      hitSlop={4}
      style={{
        flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.full,
        backgroundColor: on ? colors.primary[500] : colors.glassStrong, borderWidth: 1,
        borderColor: on ? colors.primary[500] : colors.glassBorder, ...(on ? shadows.button : shadows.sm),
      }}
    >
      <Text style={{ color: on ? "#fff" : colors.textSecondary, fontSize: 14, marginRight: 6, fontWeight: "700" }}>{icon}</Text>
      <Text style={{ color: on ? "#fff" : colors.text, fontWeight: on ? "700" : "600", fontSize: typography.fontSize.sm }}>{label}</Text>
    </TouchableOpacity>
  );
}

function ZoomButton({ label, onPress, small, accessibilityLabel }: { label: string; onPress: () => void; small?: boolean; accessibilityLabel: string }) {
  const { colors, radii, shadows } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={6}
      style={{
        width: 56, height: 56, marginBottom: 10, borderRadius: 28, alignItems: "center", justifyContent: "center",
        backgroundColor: colors.glassStrong, borderWidth: 1, borderColor: colors.glassBorder,
        ...shadows.md,
      }}
    >
      <Text style={{ fontSize: small ? 16 : 28, fontWeight: small ? "700" : "400", color: colors.text, lineHeight: small ? 20 : 32 }}>{label}</Text>
    </TouchableOpacity>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ marginTop: spacing.sm }}>
      <Text style={styles.groupTitle}>{title}</Text>
      {children}
    </View>
  );
}

function NavButton({ label, onPress, disabled, primary }: { label: string; onPress: () => void; disabled?: boolean; primary?: boolean }) {
  const { colors, radii, shadows, gradients } = useTheme();
  return (
    <TouchableOpacity
      disabled={disabled}
      onPress={onPress}
      style={{
        flex: 1, paddingVertical: 14, alignItems: "center", borderRadius: radii.full, overflow: "hidden",
        backgroundColor: primary ? "transparent" : colors.glassStrong, borderWidth: primary ? 0 : 1,
        borderColor: colors.glassBorder, opacity: disabled ? 0.4 : 1,
        ...(primary && !disabled ? shadows.button : shadows.sm),
      }}
    >
      {primary && <Gradient colors={gradients.accent} direction="horizontal" style={StyleSheet.absoluteFill} />}
      <Text style={{ fontWeight: "700", color: primary ? "#fff" : colors.text, fontSize: 16 }}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  overlayTop: { position: "absolute", top: 0, left: 0, right: 0 },
  zoomCol: { position: "absolute", alignItems: "center" },
  zoomBadge: { backgroundColor: "rgba(255,255,255,0.9)", paddingHorizontal: 10, paddingVertical: 5, minWidth: 56, alignItems: "center" },
  overlayBottom: { position: "absolute", bottom: 0, left: 0, right: 0, maxWidth: 480 },
  groupTitle: { fontSize: 12, fontWeight: "700", letterSpacing: 1.4, textTransform: "uppercase", color: "#6E665E", marginBottom: 8, marginTop: 4 },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 12, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1, marginBottom: 6 },
  swatch: { width: 14, height: 14, borderRadius: 7, marginRight: 10, borderWidth: 1, borderColor: "rgba(0,0,0,0.2)" },
  li: { color: "#1E1A17", marginBottom: 3, lineHeight: 20 },
});
