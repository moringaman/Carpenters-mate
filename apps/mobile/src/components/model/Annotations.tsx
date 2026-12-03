import React from "react";
import { View, Text, StyleSheet } from "react-native";
import Svg, { Circle, Line, Polygon } from "react-native-svg";
import type { Callout, Dimension, ExplodeRange } from "@carpenters-mate/shared-types";

/**
 * Measurements and labels drawn over the 3D view. The viewer projects each
 * annotation's points to the screen every frame (see `Projector` in
 * AssemblyViewer); this draws them flat on top, so lines stay crisp and text
 * stays readable at any zoom or angle.
 */

/** What an annotation is for: the model's own sizes, a build step's, or the tapped part's. */
export type Tone = "model" | "step" | "part";

export type AnnotationSet = { dimensions: Dimension[]; callouts: Callout[]; tone: Tone };

export type Pt = [number, number];
export type ScreenDim = {
  key: string; tone: Tone; label: string; opacity: number;
  /** Measured points, and the ends of the dimension line (offset clear of the work). */
  p0: Pt; p1: Pt; a: Pt; b: Pt;
};
export type ScreenCallout = { key: string; label: string; detail?: string; opacity: number; p: Pt };
export type ScreenAnnotations = { dims: ScreenDim[]; callouts: ScreenCallout[]; centre: Pt };

const TONES: Record<Tone, { line: string; text: string; bg: string }> = {
  model: { line: "#2F5E8C", text: "#1B3A57", bg: "rgba(255,255,255,0.94)" },
  step: { line: "#E07B1F", text: "#7A3E06", bg: "rgba(255,247,238,0.96)" },
  part: { line: "#1565C0", text: "#0D3E78", bg: "rgba(236,244,255,0.96)" },
};
const CALLOUT_DOT = "#5C3A12";
const CALLOUT_BG = "rgba(42,33,27,0.92)";

/** How far annotations fade in and out past the ends of their range. */
const FADE = 0.05;

/** Opacity (0..1) of an annotation with `range` when the explode slider is at `s`. */
export function rangeOpacity(range: ExplodeRange | undefined, s: number): number {
  if (!range) return 1;
  const [a, b] = range;
  const inFrom = a <= 0 ? 1 : (s - (a - FADE)) / FADE;
  const outTo = b >= 1 ? 1 : ((b + FADE) - s) / FADE;
  return Math.max(0, Math.min(1, inFrom, outTo));
}

const LABEL_H = 20;
const DETAIL_H = 36;
const LEADER = 34;

/** Rough width of a label in px (no text measuring on native before layout). */
const textWidth = (s: string, size: number) => s.length * size * 0.56 + 18;
const MAX_W = 280;
/** Views narrower than this (px) get name-only callouts. */
const COMPACT_BELOW = 600;

export type Rect = { x: number; y: number; w: number; h: number };

/** Where a dimension's label sits: at fraction `t` along its line. */
function dimLabelRect(d: ScreenDim, t = 0.5): Rect {
  const mx = d.a[0] + (d.b[0] - d.a[0]) * t, my = d.a[1] + (d.b[1] - d.a[1]) * t;
  const w = textWidth(d.label, 12) - 6;
  return { x: mx - w / 2, y: my - 11, w, h: 22 };
}

/** A short dimension's label sits just past one end of its line, clear of the arrows. */
function besideRect(d: ScreenDim, end: 0 | 1): Rect {
  const w = textWidth(d.label, 12) - 6;
  const len = Math.max(1, Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]));
  const ux = (d.b[0] - d.a[0]) / len, uy = (d.b[1] - d.a[1]) / len;
  // how far along the line the label's half-size reaches, so it starts just past the arrow
  const reach = Math.abs(ux) * w / 2 + Math.abs(uy) * 11 + 6;
  const [px, py] = end ? [d.b[0] + ux * reach, d.b[1] + uy * reach] : [d.a[0] - ux * reach, d.a[1] - uy * reach];
  return { x: px - w / 2, y: py - 11, w, h: 22 };
}

/** Lines shorter than this (px) carry their label beside them, not on them. */
const SHORT = 60;

const overlaps = (a: Rect, b: Rect, pad = 2) =>
  a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;

/** Spots along a dimension line a label may sit, middle first. */
const LABEL_SPOTS = [0.5, 0.35, 0.65, 0.22, 0.78, 0.12, 0.88];

export type PlacedDim = ScreenDim & { label_: Rect };

/**
 * Give each dimension's label a spot along its line where it overlaps no
 * other label, keeps on screen and out from under the controls. Dimensions
 * come most important first; one with no free spot is left out, so what is
 * drawn can always be read.
 */
export function layoutDims(dims: ScreenDim[], w: number, h: number, blocked?: Rect): PlacedDim[] {
  const placed: PlacedDim[] = [];
  for (const d of dims) {
    const short = Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) < SHORT;
    const spots: Rect[] = short ? [besideRect(d, 1), besideRect(d, 0)] : LABEL_SPOTS.map((t) => dimLabelRect(d, t));
    for (const r of spots) {
      if (r.x < 2 || r.y < 2 || r.x + r.w > w - 2 || r.y + r.h > h - 2) continue;
      if (blocked && overlaps(r, blocked, 0)) continue;
      if (placed.some((p) => overlaps(r, p.label_))) continue;
      placed.push({ ...d, label_: r });
      break;
    }
  }
  return placed;
}

type PlacedCallout = ScreenCallout & { elbow: Pt; end: Pt; side: 1 | -1; top: number; w: number; h: number };

/**
 * Put each callout's label out from the middle of the model, beside the point
 * it marks, then push labels on the same side apart so none overlap.
 */
export function layoutCallouts(callouts: ScreenCallout[], centre: Pt, w: number, h: number, obstacles: Rect[] = [], blocked?: Rect): PlacedCallout[] {
  const placed = callouts.map((c): PlacedCallout => {
    let dx = c.p[0] - centre[0], dy = c.p[1] - centre[1];
    const len = Math.hypot(dx, dy);
    if (len < 1) { dx = 0.7; dy = -0.7; } else { dx /= len; dy /= len; }
    const side: 1 | -1 = dx >= 0 ? 1 : -1;
    const elbow: Pt = [c.p[0] + dx * LEADER, c.p[1] + dy * LEADER];
    const lw = Math.max(textWidth(c.label, 13), c.detail ? textWidth(c.detail, 11) : 0);
    const lh = c.detail ? DETAIL_H : LABEL_H;
    return { ...c, elbow, end: [elbow[0] + side * 10, elbow[1]], side, top: elbow[1] - lh / 2, w: Math.min(lw, MAX_W), h: lh };
  });
  // step clear of dimension labels: up or down, whichever is the smaller move
  for (const c of placed) {
    for (const o of obstacles) {
      const x0 = c.side === 1 ? c.end[0] : c.end[0] - c.w;
      if (x0 > o.x + o.w || x0 + c.w < o.x || c.top > o.y + o.h || c.top + c.h < o.y) continue;
      const down = o.y + o.h + 4 - c.top, up = c.top + c.h + 4 - o.y;
      c.top += up < down && c.top - up >= 4 ? -up : down;
    }
  }
  for (const side of [1, -1] as const) {
    const col = placed.filter((c) => c.side === side).sort((a, b) => a.top - b.top);
    for (let i = 1; i < col.length; i++) {
      const prev = col[i - 1], cur = col[i];
      // only labels that would actually cross each other sideways
      const xOverlap = side === 1
        ? Math.min(prev.end[0] + prev.w, cur.end[0] + cur.w) - Math.max(prev.end[0], cur.end[0])
        : Math.min(prev.end[0], cur.end[0]) - Math.max(prev.end[0] - prev.w, cur.end[0] - cur.w);
      if (xOverlap <= 0) continue;
      const minTop = prev.top + prev.h + 4;
      if (cur.top < minTop) cur.top = minTop;
    }
    // keep the column on screen and clear of the controls panel: walk up from the bottom
    const xSpan = (c: PlacedCallout): [number, number] => (side === 1 ? [c.end[0], c.end[0] + c.w] : [c.end[0] - c.w, c.end[0]]);
    const crossX = (a: [number, number], b: [number, number]) => Math.min(a[1], b[1]) > Math.max(a[0], b[0]);
    for (let i = col.length - 1; i >= 0; i--) {
      const c = col[i], span = xSpan(c);
      let bottom = h - 4;
      if (blocked && crossX(span, [blocked.x, blocked.x + blocked.w]) && c.top + c.h > blocked.y - 4) bottom = Math.min(bottom, blocked.y - 4);
      const next = col[i + 1];
      if (next && crossX(span, xSpan(next))) bottom = Math.min(bottom, next.top - 4);
      if (c.top + c.h > bottom) c.top = Math.max(4, bottom - c.h);
    }
  }
  for (const c of placed) {
    // the leader bends to the middle of its (possibly moved) label
    c.elbow = [c.elbow[0], c.top + c.h / 2];
    c.end = [c.elbow[0] + c.side * 10, c.top + c.h / 2];
    // keep labels inside the view sideways
    if (c.side === 1 && c.end[0] + c.w > w - 4) c.end[0] = Math.max(4, w - 4 - c.w);
    if (c.side === -1 && c.end[0] - c.w < 4) c.end[0] = Math.min(w - 4, 4 + c.w);
  }
  return placed;
}

function arrow(tip: Pt, from: Pt, size = 7): string {
  const dx = tip[0] - from[0], dy = tip[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const bx = tip[0] - ux * size, by = tip[1] - uy * size;
  const px = -uy * size * 0.38, py = ux * size * 0.38;
  return `${tip[0]},${tip[1]} ${bx + px},${by + py} ${bx - px},${by - py}`;
}

/** An extension line from a measured point to just past the dimension line, with a small gap at the work. */
function extension(p: Pt, a: Pt): [Pt, Pt] | null {
  const dx = a[0] - p[0], dy = a[1] - p[1];
  const len = Math.hypot(dx, dy);
  if (len < 4) return null;
  const ux = dx / len, uy = dy / len;
  return [[p[0] + ux * 3, p[1] + uy * 3], [a[0] + ux * 5, a[1] + uy * 5]];
}

export function AnnotationOverlay({ data, width, height, blocked }: { data: ScreenAnnotations | null; width: number; height: number; /** Part of the view covered by controls: labels stay out of it. */ blocked?: Rect }) {
  if (!data || width < 2) return null;
  const dims = layoutDims(data.dims.filter((d) => d.opacity > 0.02 && Math.hypot(d.b[0] - d.a[0], d.b[1] - d.a[1]) > 8), width, height, blocked);
  // small views (phones) show callout names only; the detail would cover the model
  const compact = width < COMPACT_BELOW;
  const shown = data.callouts.filter((c) => c.opacity > 0.02).map((c) => (compact ? { ...c, detail: undefined } : c));
  const callouts = layoutCallouts(shown, data.centre, width, height, dims.map((d) => d.label_), blocked);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {dims.map((d) => {
          const t = TONES[d.tone];
          const e0 = extension(d.p0, d.a), e1 = extension(d.p1, d.b);
          return (
            <React.Fragment key={d.key}>
              {e0 && <Line x1={e0[0][0]} y1={e0[0][1]} x2={e0[1][0]} y2={e0[1][1]} stroke={t.line} strokeWidth={1} strokeOpacity={0.7 * d.opacity} />}
              {e1 && <Line x1={e1[0][0]} y1={e1[0][1]} x2={e1[1][0]} y2={e1[1][1]} stroke={t.line} strokeWidth={1} strokeOpacity={0.7 * d.opacity} />}
              <Line x1={d.a[0]} y1={d.a[1]} x2={d.b[0]} y2={d.b[1]} stroke={t.line} strokeWidth={1.5} strokeOpacity={d.opacity} />
              <Polygon points={arrow(d.a, d.b)} fill={t.line} fillOpacity={d.opacity} />
              <Polygon points={arrow(d.b, d.a)} fill={t.line} fillOpacity={d.opacity} />
            </React.Fragment>
          );
        })}
        {callouts.map((c) => (
          <React.Fragment key={c.key}>
            <Line x1={c.p[0]} y1={c.p[1]} x2={c.elbow[0]} y2={c.elbow[1]} stroke={CALLOUT_DOT} strokeWidth={1.25} strokeOpacity={c.opacity} />
            <Line x1={c.elbow[0]} y1={c.elbow[1]} x2={c.end[0]} y2={c.end[1]} stroke={CALLOUT_DOT} strokeWidth={1.25} strokeOpacity={c.opacity} />
            <Circle cx={c.p[0]} cy={c.p[1]} r={4.5} fill="#fff" fillOpacity={c.opacity} stroke={CALLOUT_DOT} strokeWidth={2} strokeOpacity={c.opacity} />
          </React.Fragment>
        ))}
      </Svg>
      {dims.map((d) => {
        const t = TONES[d.tone];
        const mx = d.label_.x + d.label_.w / 2, my = d.label_.y + 11;
        return (
          <View key={`l-${d.key}`} style={[styles.dimWrap, { left: mx - 110, top: my - 11, opacity: d.opacity }]}>
            <Text numberOfLines={1} style={[styles.dimText, { color: t.text, backgroundColor: t.bg, borderColor: t.line }]}>{d.label}</Text>
          </View>
        );
      })}
      {callouts.map((c) => (
        <View
          key={`l-${c.key}`}
          style={[
            styles.callout,
            { top: c.top, maxWidth: MAX_W, opacity: c.opacity },
            c.side === 1 ? { left: c.end[0] } : { right: width - c.end[0] },
          ]}
        >
          <Text numberOfLines={1} style={styles.calloutLabel}>{c.label}</Text>
          {c.detail ? <Text numberOfLines={1} style={styles.calloutDetail}>{c.detail}</Text> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  dimWrap: { position: "absolute", width: 220, alignItems: "center" },
  dimText: {
    fontSize: 12, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, borderWidth: 1,
    overflow: "hidden", fontVariant: ["tabular-nums"],
  },
  callout: { position: "absolute", backgroundColor: CALLOUT_BG, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  calloutLabel: { color: "#fff", fontSize: 13, fontWeight: "700" },
  calloutDetail: { color: "#E9DCCB", fontSize: 11, marginTop: 1 },
});
