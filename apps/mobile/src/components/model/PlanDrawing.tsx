import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, Platform } from "react-native";
import Svg, { G, Line, Polygon, Rect, TSpan, Text as SvgText } from "react-native-svg";
import { worldBox } from "@carpenters-mate/geometry-engine";
import type { AssemblyModel, PartInstance } from "@carpenters-mate/shared-types";
import { colorFor } from "./AssemblyViewer";

/**
 * The 2D plan of a design: a front elevation and a side elevation, drawn to
 * scale from the same model as the 3D view, with the overall sizes and the
 * sizes of the part that is tapped. Parts can be tapped like in 3D, and a
 * build step's parts are picked out the same way (earlier steps faded, later
 * steps left out).
 */

type Box = { id: string; part: PartInstance; min: number[]; max: number[] };

const INK = "#3B2A1A";
const DIM = "#2F5E8C";
const HIGHLIGHT = "#E07B1F";
const SELECTED = "#1565C0";
const GLASS = "#BFD9E8";

/** Room around each view for its dimension lines and title (px). */
const PAD = { left: 56, right: 24, top: 52, bottom: 40 };
const GAP = 48;

/** The app's sans-serif on the web (SVG text would otherwise fall back to serif); the platform font on devices. */
const FONT = Platform.OS === "web" ? "Inter, system-ui, -apple-system, Segoe UI, Roboto, sans-serif" : undefined;

const r1 = (n: number) => `${Math.round(n * 10) / 10}`;

function Arrow({ x, y, dx, dy, color }: { x: number; y: number; dx: number; dy: number; color: string }) {
  const s = 6, w = 3;
  const px = -dy, py = dx;
  return <Polygon points={`${x},${y} ${x - dx * s + px * w},${y - dy * s + py * w} ${x - dx * s - px * w},${y - dy * s - py * w}`} fill={color} />;
}

/** A horizontal or vertical dimension line with its value, `out` px clear of the work. */
function Dim({ a, b, out, label, color = DIM, vertical }: { a: number; b: number; out: number; label: string; color?: string; vertical?: boolean }) {
  if (Math.abs(b - a) < 6) return null;
  const mid = (a + b) / 2;
  if (vertical) {
    return (
      <G>
        <Line x1={out} y1={a} x2={out} y2={b} stroke={color} strokeWidth={1.25} />
        <Arrow x={out} y={a} dx={0} dy={-1} color={color} />
        <Arrow x={out} y={b} dx={0} dy={1} color={color} />
        <SvgText fontFamily={FONT} x={out - 6} y={mid} fontSize={12} fontWeight="700" fill={color} textAnchor="middle" rotation={-90} originX={out - 6} originY={mid}>{label}</SvgText>
      </G>
    );
  }
  return (
    <G>
      <Line x1={a} y1={out} x2={b} y2={out} stroke={color} strokeWidth={1.25} />
      <Arrow x={a} y={out} dx={-1} dy={0} color={color} />
      <Arrow x={b} y={out} dx={1} dy={0} color={color} />
      <SvgText fontFamily={FONT} x={mid} y={out - 6} fontSize={12} fontWeight="700" fill={color} textAnchor="middle">{label}</SvgText>
    </G>
  );
}

export function PlanDrawing({
  model, selectedId, onSelect, highlightIds, fadedIds, hiddenIds,
}: {
  model: AssemblyModel;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  highlightIds?: Set<string>;
  fadedIds?: Set<string>;
  hiddenIds?: Set<string>;
}) {
  const [size, setSize] = useState({ w: 0, h: 0 });

  // hardware (dowels, screws, hinges) would only clutter a 2D plan
  const boxes: Box[] = useMemo(
    () => model.parts.filter((p) => p.category !== "hardware").map((p) => ({ id: p.id, part: p, ...worldBox(p) })),
    [model],
  );
  const ext = useMemo(() => {
    const min = [0, 1, 2].map((i) => Math.min(...boxes.map((b) => b.min[i])));
    const max = [0, 1, 2].map((i) => Math.max(...boxes.map((b) => b.max[i])));
    return { min, max, size: [0, 1, 2].map((i) => max[i] - min[i]) };
  }, [boxes]);

  const [W, H, D] = ext.size;
  const { w, h } = size;
  // front and side next to each other, or one above the other: whichever draws them bigger
  const across = Math.min((w - 2 * (PAD.left + PAD.right) - GAP) / (W + D), (h - PAD.top - PAD.bottom) / H);
  const stacked = Math.min((w - PAD.left - PAD.right) / Math.max(W, D), (h - 2 * (PAD.top + PAD.bottom) - GAP) / (H * 2));
  const sideBySide = across >= stacked;
  const fit = sideBySide ? across : stacked;
  const s = Math.max(0.01, fit);

  // where each view's drawing starts (top-left, px)
  const frontX = PAD.left, frontY = PAD.top;
  const sideX = sideBySide ? PAD.left + W * s + PAD.right + GAP + PAD.left : PAD.left;
  const sideY = sideBySide ? PAD.top : PAD.top + H * s + PAD.bottom + GAP + PAD.top;

  // front: x right, y up; side (seen from the right): front of the work on the left, depth going right
  const fx = (x: number) => frontX + (x - ext.min[0]) * s;
  const sx = (z: number) => sideX + (z - ext.min[2]) * s;
  const vy = (y: number, top: number) => top + (ext.max[1] - y) * s;

  const visible = boxes.filter((b) => !hiddenIds?.has(b.id));
  // painter's order: the parts nearest the viewer are drawn last
  const frontOrder = [...visible].sort((a, b) => b.max[2] - a.max[2] || b.min[2] - a.min[2]);
  const sideOrder = [...visible].sort((a, b) => a.max[0] - b.max[0] || a.min[0] - b.min[0]);

  const style = (b: Box) => {
    const sel = b.id === selectedId;
    const hi = highlightIds?.has(b.id);
    const faded = fadedIds?.has(b.id) || (highlightIds && !hi && !sel);
    const glass = b.part.category === "glass";
    return {
      fill: sel ? "#D6E6FA" : glass ? GLASS : colorFor(b.part.material),
      fillOpacity: glass ? 0.45 : faded ? 0.25 : 0.95,
      stroke: sel ? SELECTED : hi ? HIGHLIGHT : INK,
      strokeOpacity: faded ? 0.35 : 1,
      strokeWidth: sel || hi ? 2 : 1,
    };
  };

  const sel = boxes.find((b) => b.id === selectedId && !hiddenIds?.has(b.id));

  const views = w > 0 && h > 0 && W > 0 && H > 0;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {views && (
        <Svg width={w} height={h}>
          {/* tapping the paper clears the selection */}
          <Rect x={0} y={0} width={w} height={h} fill="transparent" onPress={() => onSelect(null)} />

          <SvgText fontFamily={FONT} x={frontX} y={frontY - 34} fontSize={13} fontWeight="800" fill={INK}>FRONT</SvgText>
          {frontOrder.map((b) => (
            <Rect key={`f-${b.id}`} x={fx(b.min[0])} y={vy(b.max[1], frontY)} width={Math.max(0.5, (b.max[0] - b.min[0]) * s)} height={Math.max(0.5, (b.max[1] - b.min[1]) * s)} {...style(b)} onPress={() => onSelect(b.id === selectedId ? null : b.id)} />
          ))}
          <Dim a={fx(ext.min[0])} b={fx(ext.max[0])} out={frontY - 14} label={`${r1(W)}`} />
          <Dim a={vy(ext.max[1], frontY)} b={vy(ext.min[1], frontY)} out={frontX - 18} label={`${r1(H)}`} vertical />

          <SvgText fontFamily={FONT} x={sideX} y={sideY - 34} fontSize={13} fontWeight="800" fill={INK}>SIDE</SvgText>
          {sideOrder.map((b) => (
            <Rect key={`s-${b.id}`} x={sx(b.min[2])} y={vy(b.max[1], sideY)} width={Math.max(0.5, (b.max[2] - b.min[2]) * s)} height={Math.max(0.5, (b.max[1] - b.min[1]) * s)} {...style(b)} onPress={() => onSelect(b.id === selectedId ? null : b.id)} />
          ))}
          <Dim a={sx(ext.min[2])} b={sx(ext.max[2])} out={sideY - 14} label={`${r1(D)}`} />
          <Dim a={vy(ext.max[1], sideY)} b={vy(ext.min[1], sideY)} out={sideX - 18} label={`${r1(H)}`} vertical />

          {/* the tapped part's sizes, below each view */}
          {sel && (
            <G>
              <Dim a={fx(sel.min[0])} b={fx(sel.max[0])} out={vy(ext.min[1], frontY) + 22} label={r1(sel.max[0] - sel.min[0])} color={SELECTED} />
              <Dim a={vy(sel.max[1], frontY)} b={vy(sel.min[1], frontY)} out={fx(ext.max[0]) + 14} label={r1(sel.max[1] - sel.min[1])} color={SELECTED} vertical />
              <Dim a={sx(sel.min[2])} b={sx(sel.max[2])} out={vy(ext.min[1], sideY) + 22} label={r1(sel.max[2] - sel.min[2])} color={SELECTED} />
            </G>
          )}
        </Svg>
      )}
      {sel && (
        <View pointerEvents="none" style={styles.tag}>
          <Text style={styles.tagText}>{sel.part.name}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { position: "absolute", right: 16, top: 16, backgroundColor: "rgba(21,101,192,0.92)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  tagText: { color: "#fff", fontWeight: "700" },
});
