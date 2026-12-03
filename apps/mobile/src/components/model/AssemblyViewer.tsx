import React, { useEffect, useMemo, useRef, useState, useImperativeHandle, forwardRef } from "react";
import { View, PanResponder, Platform, StyleSheet, LayoutChangeEvent, GestureResponderEvent } from "react-native";
import { Canvas, useFrame, useThree } from "@react-three/fiber/native";
import * as THREE from "three";
import { boardMesh, partDimensions, rotate, worldBox } from "@carpenters-mate/geometry-engine";
import type { AssemblyModel, CameraPreset, Dimension, Feature, ModelAnnotations, PartInstance, Vec3 } from "@carpenters-mate/shared-types";
import { AnnotationOverlay, AnnotationSet, Pt, Rect, ScreenAnnotations, rangeOpacity } from "./Annotations";

/** mm → scene units (metres). */
const S = 0.001;

export const MATERIAL_COLORS: Record<string, string> = {
  plywood: "#E2C08D",
  mdf: "#B7AE9F",
  pine: "#E9B465",
  oak: "#C49A63",
  sapele: "#9C5A3C",
  accoya: "#E8D6B5",
  glass: "#A9D3E8",
  brass: "#C9A227",
  iron: "#4A4A4F",
  steel: "#8A9099",
  beech: "#D9B98C",
  plastic: "#3A3A3F",
};
export const colorFor = (material: string) => MATERIAL_COLORS[material] ?? "#CFC7BA";

const HIGHLIGHT = "#E07B1F";
const SELECTED = "#1565C0";
const RECESS = "#3B2A1A";

/** Orbit state: azimuth (deg, 0 = looking at the front), polar (deg from straight down), radius (m), look-at point (scene units). */
type Orbit = {
  theta: number; phi: number; radius: number; target: [number, number, number];
  /** Framed on a part: don't pull back as the model explodes. */
  fixed?: boolean;
};

/** Vertical field of view, degrees. */
const FOV = 40;
/** Closest the camera may get to its look-at point (m): close enough to read a 3 mm louvre pin. */
export const MIN_RADIUS = 0.012;

export function presetOrbit(preset: CameraPreset, fitRadius: number, target: [number, number, number] = [0, 0, 0]): Orbit {
  const r = fitRadius;
  switch (preset) {
    case "front": return { theta: 0, phi: 82, radius: r, target };
    case "back": return { theta: 180, phi: 75, radius: r, target };
    case "top": return { theta: 0, phi: 8, radius: r, target };
    case "detail": return { theta: 32, phi: 60, radius: r * 0.35, target };
    case "iso":
    default: return { theta: 35, phi: 66, radius: r, target };
  }
}

/** Camera distance (m) that fits a sphere of radius `r` (m) in a view of the given aspect (w/h). */
export function fitDistance(r: number, aspect: number): number {
  const half = rad(FOV / 2);
  const hHalf = Math.atan(Math.tan(half) * Math.max(0.1, aspect));
  return (r / Math.sin(Math.min(half, hHalf))) * 1.22;
}

/**
 * Model space is x right, y up, z towards the back (front at z = 0).
 * three.js cameras look down -z, so the model is drawn inside a group mirrored
 * in z (scale 1, 1, -1): parts keep their model positions and rotations, and
 * the front of the piece faces a camera at +z.
 */
const MIRROR: [number, number, number] = [1, 1, -1];
/** Model mm → coordinates inside the mirrored group (centred, metres). */
function toModel(p: Vec3, centre: Vec3): [number, number, number] {
  return [(p[0] - centre[0]) * S, (p[1] - centre[1]) * S, (p[2] - centre[2]) * S];
}
/** Model mm → world scene coordinates (outside the mirrored group), e.g. for the camera. */
function toScene(p: Vec3, centre: Vec3): [number, number, number] {
  const [x, y, z] = toModel(p, centre);
  return [x, y, -z];
}
const rad = (d: number) => (d * Math.PI) / 180;

/**
 * Explode offset for a part at slider value s (0..1). Models with a second
 * stage use the first half of the slider for `explode` and the second half
 * for `explode2`.
 */
export function explodeOffset(p: PartInstance, s: number, twoStage: boolean): Vec3 {
  const s1 = twoStage ? Math.min(1, s * 2) : s;
  const s2 = twoStage ? Math.max(0, s * 2 - 1) : 0;
  const e2 = p.explode2 ?? [0, 0, 0];
  return [p.explode[0] * s1 + e2[0] * s2, p.explode[1] * s1 + e2[1] * s2, p.explode[2] * s1 + e2[2] * s2];
}

export type ViewerHandle = {
  setPreset: (p: CameraPreset, focus?: Vec3) => void;
  /** Zoom by a factor (> 1 = closer) toward the middle of the view. */
  zoomBy: (factor: number) => void;
  /** Frame the whole model, keeping the current viewing angle. */
  fit: () => void;
  /**
   * Frame parts close up (at their exploded positions). With `keepDistance`
   * only the look-at point moves, e.g. to follow a part as the model explodes.
   */
  frameParts: (ids: string[], opts?: { keepDistance?: boolean; /** Raise the parts on screen by this fraction of their size. */ lift?: number }) => void;
  /** Frame one feature of a part close up, e.g. a tenon and its shoulder. */
  frameFeature: (partId: string, featureIndex: number, opts?: { keepDistance?: boolean }) => void;
};

type Props = {
  model: AssemblyModel;
  explode: number;
  selectedId?: string | null;
  /** Parts to show highlighted (current build step). */
  highlightIds?: Set<string>;
  /** Parts to show faded (earlier build steps). */
  fadedIds?: Set<string>;
  /** Parts to hide (later build steps). */
  hiddenIds?: Set<string>;
  /** A build step's measurements. */
  dimensions?: Dimension[];
  /** The model's measurements and labels to show (already filtered by the viewer's toggles). */
  annotations?: ModelAnnotations | null;
  /** Show the sizes of the selected part. */
  measureSelected?: boolean;
  /** Part of the view (px) covered by controls, kept clear of labels. */
  blocked?: Rect;
  onSelect?: (id: string | null) => void;
  /** Angle (degrees) applied to parts flagged `tilt`, e.g. louvres: 0 = open. */
  tiltAngle?: number;
  /** Zoom level, percent of the fit-to-view distance (100 = whole model fits). */
  onZoomChange?: (percent: number) => void;
};

const DOUBLE_TAP_MS = 300;

export const AssemblyViewer = forwardRef<ViewerHandle, Props>(function AssemblyViewer(props, ref) {
  const { model } = props;
  const centre: Vec3 = [model.overall.width / 2, model.overall.height / 2, model.overall.depth / 2];
  const size = Math.max(model.overall.width, model.overall.height, model.overall.depth) * S;
  const halfDiag = Math.hypot(model.overall.width, model.overall.height, model.overall.depth) * S / 2;
  const twoStage = useMemo(() => model.parts.some((p) => p.explode2), [model]);

  const layout = useRef({ w: 1, h: 1 });
  const fitR = () => fitDistance(halfDiag, layout.current.w / layout.current.h);
  const maxR = () => Math.max(fitR() * 4, size * 6);
  const target = useRef<Orbit>(presetOrbit("iso", fitDistance(halfDiag, 1.4)));
  const bridge = useRef<{ camera?: THREE.Camera; group?: THREE.Group }>({});

  // Live values the (memoised) gesture handlers need.
  const live = useRef(props);
  live.current = props;

  const lastZoom = useRef(0);
  const setOrbit = (o: Orbit) => {
    target.current = { ...o, radius: Math.min(maxR(), Math.max(MIN_RADIUS, o.radius)) };
    const pct = Math.round((fitR() / target.current.radius) * 100);
    if (pct !== lastZoom.current) { lastZoom.current = pct; live.current.onZoomChange?.(pct); }
  };

  /** Scene point under a screen point: the nearest visible part, else the plane through the look-at point. */
  // the model's size changed (sizes edited): keep the camera, re-report the zoom level
  useEffect(() => { setOrbit(target.current); }, [halfDiag]);

  const pointAt = (x: number, y: number): THREE.Vector3 => {
    const { camera, group } = bridge.current;
    const t = new THREE.Vector3(...target.current.target);
    if (!camera) return t;
    const ndc = new THREE.Vector2((x / layout.current.w) * 2 - 1, -(y / layout.current.h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hit = group && ray.intersectObjects(group.children, true).find((h) => isVisible(h.object) && h.object.userData.partId);
    if (hit) return hit.point.clone();
    const normal = camera.getWorldDirection(new THREE.Vector3());
    const out = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(normal, t), out) ?? t;
  };

  /** Zoom by `factor` (> 1 = closer) keeping the scene point `anchor` still on screen. */
  const zoomToward = (from: Orbit, anchor: THREE.Vector3, factor: number) => {
    const r = Math.min(maxR(), Math.max(MIN_RADIUS, from.radius / factor));
    const f = 1 - r / from.radius;
    setOrbit({
      ...from, radius: r,
      target: [0, 1, 2].map((i) => from.target[i] + (anchor.getComponent(i) - from.target[i]) * f) as [number, number, number],
    });
  };

  const frameBox = (min: THREE.Vector3, max: THREE.Vector3, keepDistance?: boolean, lift = 0) => {
    const c = min.clone().add(max).multiplyScalar(0.5);
    const r = Math.max(0.004, min.distanceTo(max) / 2);
    const t = target.current;
    // `lift` raises the parts on screen (a fraction of their size), e.g. clear of controls along the bottom
    setOrbit({ ...t, target: [c.x, c.y - r * lift, c.z], radius: keepDistance ? t.radius : fitDistance(r, layout.current.w / layout.current.h) * (1.15 + lift), fixed: true });
  };

  useImperativeHandle(ref, () => ({
    setPreset: (p, focus) => setOrbit(presetOrbit(p, fitR(), focus ? toScene(focus, centre) : [0, 0, 0])),
    zoomBy: (factor) => zoomToward(target.current, new THREE.Vector3(...target.current.target), factor),
    fit: () => setOrbit({ ...target.current, target: [0, 0, 0], radius: fitR(), fixed: false }),
    frameParts: (ids, opts) => {
      const { explode, tiltAngle } = live.current;
      const parts = model.parts.filter((p) => ids.includes(p.id));
      if (!parts.length) return;
      const min = new THREE.Vector3(Infinity, Infinity, Infinity), max = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
      for (const p of parts) {
        const o = explodeOffset(p, explode, twoStage);
        const b = worldBox(p);
        // a tilted louvre sweeps out its width in both directions
        const grow = p.tilt && tiltAngle ? Math.max(p.size.width, p.size.thickness) / 2 : 0;
        for (const corner of [b.min, b.max]) {
          const s = toScene([corner[0] + o[0], corner[1] + o[1], corner[2] + o[2]], centre);
          min.min(new THREE.Vector3(...s).subScalar(grow * S));
          max.max(new THREE.Vector3(...s).addScalar(grow * S));
        }
      }
      frameBox(min, max, opts?.keepDistance, opts?.lift);
    },
    frameFeature: (partId, idx, opts) => {
      const p = model.parts.find((x) => x.id === partId);
      const f = p?.features[idx];
      if (!p || !f) return;
      const local = featureCentre(p, f);
      const w = rotate(local, p.rotation);
      const o = explodeOffset(p, live.current.explode, twoStage);
      const c = new THREE.Vector3(...toScene([p.position[0] + w[0] + o[0], p.position[1] + w[1] + o[1], p.position[2] + w[2] + o[2]], centre));
      // show the feature with some of the timber around it (the shoulder of a tenon)
      const h = Math.max(f.dims.length, f.dims.width, f.dims.depth, 20) * 1.6 * S;
      frameBox(c.clone().subScalar(h), c.clone().addScalar(h), opts?.keepDistance);
    },
  }), [model, size, halfDiag, twoStage, centre[0], centre[1], centre[2]]);

  const pick = (x: number, y: number) => {
    const { camera, group } = bridge.current;
    if (!camera || !group) return;
    const ndc = new THREE.Vector2((x / layout.current.w) * 2 - 1, -(y / layout.current.h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(group.children, true).filter((h) => isVisible(h.object) && h.object.userData.partId);
    live.current.onSelect?.(hits.length ? (hits[0].object.userData.partId as string) : null);
  };

  // One finger drags to orbit; two fingers pinch to zoom toward the pinch point
  // and drag to pan; a tap picks a part; a double tap zooms in on the tapped point.
  const gesture = useRef({
    x: 0, y: 0, moved: false, start: { ...target.current },
    pinch: null as null | { dist: number; mid: [number, number]; anchor: THREE.Vector3; start: Orbit },
    lastTap: { t: 0, x: 0, y: 0 },
  });
  const responder = useMemo(() => PanResponder.create({
    // Capture so our orbit/pick wins over the Canvas' own touch handling.
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onMoveShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e: GestureResponderEvent) => {
      const g = gesture.current;
      g.x = e.nativeEvent.locationX; g.y = e.nativeEvent.locationY;
      g.moved = false; g.pinch = null; g.start = { ...target.current };
    },
    onPanResponderMove: (e, s) => {
      const g = gesture.current;
      const touches = e.nativeEvent.touches;
      if (touches.length >= 2) {
        const [a, b] = touches;
        const d = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
        // pinch midpoint in view coordinates (locationX/Y of the first touch + page offset)
        const ox = a.pageX - a.locationX, oy = a.pageY - a.locationY;
        const mid: [number, number] = [(a.pageX + b.pageX) / 2 - ox, (a.pageY + b.pageY) / 2 - oy];
        if (!g.pinch) {
          g.pinch = { dist: Math.max(1, d), mid, anchor: pointAt(mid[0], mid[1]), start: { ...target.current, target: [...target.current.target] as [number, number, number] } };
        }
        const p = g.pinch;
        g.moved = true;
        zoomToward(p.start, p.anchor, d / p.dist);
        // two-finger drag pans: move the look-at point with the fingers
        const { camera } = bridge.current;
        if (camera) {
          const perPx = (2 * target.current.radius * Math.tan(rad(FOV / 2))) / layout.current.h;
          const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
          const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
          const dx = (mid[0] - p.mid[0]) * perPx, dy = (mid[1] - p.mid[1]) * perPx;
          const t = target.current.target;
          target.current.target = [t[0] - right.x * dx + up.x * dy, t[1] - right.y * dx + up.y * dy, t[2] - right.z * dx + up.z * dy];
        }
        return;
      }
      if (Math.abs(s.dx) + Math.abs(s.dy) > 6) g.moved = true;
      if (g.pinch) return; // finishing a pinch
      setOrbit({
        ...target.current,
        theta: g.start.theta - s.dx * 0.35,
        phi: Math.min(175, Math.max(5, g.start.phi - s.dy * 0.35)),
      });
    },
    onPanResponderRelease: () => {
      const g = gesture.current;
      if (g.moved) return;
      const now = Date.now();
      const { lastTap } = g;
      if (now - lastTap.t < DOUBLE_TAP_MS && Math.hypot(g.x - lastTap.x, g.y - lastTap.y) < 40) {
        g.lastTap = { t: 0, x: 0, y: 0 };
        zoomToward(target.current, pointAt(g.x, g.y), 2);
        return;
      }
      g.lastTap = { t: now, x: g.x, y: g.y };
      pick(g.x, g.y);
    },
  }), [size, halfDiag]);

  const [viewSize, setViewSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) => {
    layout.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
    setViewSize(layout.current);
  };

  // Measurements and labels: projected to the screen each frame, drawn on top.
  const { dimensions, annotations, measureSelected, selectedId } = props;
  const annotationSets = useMemo((): AnnotationSet[] => {
    const sets: AnnotationSet[] = [];
    const sel = measureSelected && selectedId ? model.parts.find((p) => p.id === selectedId) : undefined;
    // a tapped part's own sizes replace the model's, so the two don't crowd each other
    if (annotations) sets.push({ dimensions: sel ? [] : annotations.dimensions, callouts: annotations.callouts, tone: "model" });
    if (sel) sets.push({ dimensions: partDimensions(sel), callouts: [], tone: "part" });
    if (dimensions?.length) sets.push({ dimensions, callouts: [], tone: "step" });
    return sets;
  }, [model, dimensions, annotations, measureSelected, selectedId]);
  const [screen, setScreen] = useState<ScreenAnnotations | null>(null);
  useEffect(() => { if (!annotationSets.length) setScreen(null); }, [annotationSets.length]);

  // Mouse wheel zoom toward the cursor (web build).
  const viewRef = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const el = viewRef.current as unknown as HTMLElement | null;
    if (!el?.addEventListener) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomToward(target.current, pointAt(e.clientX - r.left, e.clientY - r.top), Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [size, halfDiag]);

  // Keep the floor under the lowest exploded part.
  const floorY = (-centre[1] + Math.min(0, ...model.parts.map((p) => explodeOffset(p, props.explode, twoStage)[1]))) * S;

  return (
    <View ref={viewRef} style={StyleSheet.absoluteFill} onLayout={onLayout} {...responder.panHandlers}>
      <Canvas camera={{ fov: FOV, near: 0.005, far: 100, position: [0, 0, size * 2] }} style={{ flex: 1 }}>
        <color attach="background" args={["#F7F4F0"]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[2, 4, 3]} intensity={1.6} />
        <directionalLight position={[-3, 2, -2]} intensity={0.5} />
        <CameraRig target={target} bridge={bridge} explode={props.explode} size={size} />
        <Scene {...props} centre={centre} bridge={bridge} twoStage={twoStage} />
        <Floor y={floorY} size={size} />
        {annotationSets.length > 0 && (
          <Projector
            sets={annotationSets}
            model={model}
            centre={centre}
            explode={props.explode}
            twoStage={twoStage}
            hiddenIds={props.hiddenIds}
            layout={layout}
            onChange={setScreen}
          />
        )}
      </Canvas>
      {annotationSets.length > 0 && <AnnotationOverlay data={screen} width={viewSize.w} height={viewSize.h} blocked={props.blocked} />}
    </View>
  );
});

/** Centre of a feature in the part's local frame (mm, part centre at the origin). Tenons/horns: at the shoulder. */
function featureCentre(part: PartInstance, f: Feature): Vec3 {
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const fl = f.dims.length;
  const along = -L / 2 + (f.offset ?? (L - fl) / 2) + fl / 2;
  const across = f.across ?? 0;
  switch (f.face) {
    case "end-left": return f.type === "tenon" || f.type === "horn" ? [-L / 2 - fl / 4, 0, 0] : [-L / 2, across, 0];
    case "end-right": return f.type === "tenon" || f.type === "horn" ? [L / 2 + fl / 4, 0, 0] : [L / 2, across, 0];
    case "edge-top": return [along, W / 2, across];
    case "edge-bottom": return [along, -W / 2, across];
    case "face": return [along, across, T / 2];
    case "back": return [along, across, -T / 2];
    default: return [along, 0, 0];
  }
}

function isVisible(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

function CameraRig({ target, bridge, explode, size }: { target: React.MutableRefObject<Orbit>; bridge: React.MutableRefObject<{ camera?: THREE.Camera }>; explode: number; size: number }) {
  const { camera } = useThree();
  const cur = useRef<Orbit>({ ...target.current, target: [...target.current.target] as [number, number, number] });
  bridge.current.camera = camera;
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 8);
    const t = target.current, c = cur.current;
    // shortest way round for azimuth
    const dTheta = ((t.theta - c.theta + 540) % 360) - 180;
    c.theta += dTheta * k;
    c.phi += (t.phi - c.phi) * k;
    // pull back as the model explodes so parts stay in view (not for close-ups)
    const pull = t.fixed ? 1 : t.radius < size * 1.2 ? 1 + explode * 0.3 : 1 + explode * 0.5;
    // ease the distance in log space so zooming feels even at every scale
    const goal = t.radius * pull;
    c.radius = Math.exp(Math.log(c.radius) + (Math.log(goal) - Math.log(c.radius)) * k);
    for (let i = 0; i < 3; i++) c.target[i] += (t.target[i] - c.target[i]) * k;
    const th = rad(c.theta), ph = rad(c.phi);
    camera.position.set(
      c.target[0] + c.radius * Math.sin(ph) * Math.sin(th),
      c.target[1] + c.radius * Math.cos(ph),
      c.target[2] + c.radius * Math.sin(ph) * Math.cos(th),
    );
    camera.lookAt(c.target[0], c.target[1], c.target[2]);
    // near/far follow the distance so close-ups of small joints don't clip
    const cam = camera as THREE.PerspectiveCamera;
    const near = Math.min(0.05, Math.max(0.0005, c.radius * 0.05));
    const far = Math.max(size * 20, c.radius * 10);
    if (Math.abs(cam.near - near) / near > 0.05 || cam.far !== far) {
      cam.near = near; cam.far = far; cam.updateProjectionMatrix();
    }
  });
  return null;
}

function Floor({ y, size }: { y: number; size: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y - 0.001, 0]}>
      <planeGeometry args={[size * 6, size * 6]} />
      <meshStandardMaterial color="#FAF1E8" />
    </mesh>
  );
}

function Scene(props: Props & { centre: Vec3; bridge: React.MutableRefObject<{ group?: THREE.Group }>; twoStage: boolean }) {
  const { model, explode, selectedId, highlightIds, fadedIds, hiddenIds, bridge, centre, twoStage, tiltAngle = 0 } = props;
  return (
    <>
      <group scale={MIRROR} ref={(g) => { if (g) bridge.current.group = g; }}>
        {model.parts.map((p) => (
          <PartMesh
            key={p.id}
            part={p}
            centre={centre}
            offset={explodeOffset(p, explode, twoStage)}
            hidden={!!hiddenIds?.has(p.id)}
            faded={!!fadedIds?.has(p.id)}
            highlighted={!!highlightIds?.has(p.id)}
            selected={selectedId === p.id}
            tiltAngle={p.tilt ? tiltAngle : 0}
          />
        ))}
      </group>
    </>
  );
}

/**
 * Body geometry in the part's local frame (L along x, W along y, T along z).
 * A bevel feature on a face turns the body into an extruded profile with the
 * first `width` mm of that face sloping down by `depth` mm.
 */
function bodyGeometry(part: PartInstance): THREE.BufferGeometry {
  const L = part.size.length * S, W = part.size.width * S, T = part.size.thickness * S;
  const bevel = part.features.find((f) => f.type === "bevel" && (f.face === "face" || f.face === "back"));
  if (!bevel) {
    // rebates, grooves and housings cut into the board (engine mesh, mm → m)
    const cut = boardMesh(part);
    if (!cut) return new THREE.BoxGeometry(L, W, T);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(cut.positions.map((v) => v * S), 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(cut.normals, 3));
    return g;
  }
  const run = bevel.dims.width * S, drop = bevel.dims.depth * S;
  const sz = bevel.face === "back" ? -1 : 1; // which z face slopes
  // Profile in (y, z): the sloped face runs from y = -W/2 (drop) to y = -W/2 + run (full).
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, -sz * T / 2);
  shape.lineTo(W / 2, -sz * T / 2);
  shape.lineTo(W / 2, sz * T / 2);
  shape.lineTo(-W / 2 + run, sz * T / 2);
  shape.lineTo(-W / 2, sz * (T / 2 - drop));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
  g.translate(0, 0, -L / 2);
  // shape (x, y, extrude z) → local (y, z, x)
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  return g;
}

type Box = { size: [number, number, number]; pos: [number, number, number]; recess: boolean };

/** Extra geometry for features: tenons and horns stick out of the ends; recesses show as dark inlays on their face. */
function featureBoxes(part: PartInstance): Box[] {
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const out: Box[] = [];
  const e = 0.6; // inlay proud of the surface, mm
  // features already cut into the body (no bevel on the board) need no marker
  const cutIdx = new Set(part.features.some((f) => f.type === "bevel" && (f.face === "face" || f.face === "back")) ? [] : boardMesh(part)?.cut ?? []);
  part.features.forEach((f, fi) => {
    if (cutIdx.has(fi)) return;
    const { length: fl, width: fw, depth: fd } = f.dims;
    const along = -L / 2 + (f.offset ?? (L - fl) / 2) + fl / 2;
    const across = f.across ?? 0;
    if (f.type === "tenon" || f.type === "horn") {
      const sx = f.face === "end-left" ? -1 : 1;
      const w = f.type === "horn" ? W * 0.9 : fw;
      const t = f.type === "horn" ? T * 0.9 : fd;
      out.push({ size: [fl, w, t], pos: [sx * (L / 2 + fl / 2), 0, 0], recess: false });
      return;
    }
    // pockets are filled by their pocket piece; bevels shape the body instead
    if (f.type === "bevel" || f.type === "pocket") return;
    switch (f.face) {
      case "edge-top":
      case "edge-bottom": {
        const sy = f.face === "edge-top" ? 1 : -1;
        // rebates open to the local -Z (outside) face; others are centred
        const z = f.type === "rebate" ? -T / 2 + fw / 2 : across;
        out.push({ size: [fl, e, Math.min(fw, T)], pos: [along, sy * (W / 2 + e / 2), z], recess: true });
        break;
      }
      case "face":
      case "back": {
        const sz = f.face === "face" ? 1 : -1;
        out.push({ size: [fl, Math.min(fw, W), e], pos: [along, across, sz * (T / 2 + e / 2)], recess: true });
        break;
      }
      default: {
        const sx = f.face === "end-left" ? -1 : 1;
        out.push({ size: [e, Math.min(fl, W), Math.min(fw, T)], pos: [sx * (L / 2 + e / 2), across, 0], recess: true });
      }
    }
  });
  return out;
}

function PartMesh({ part, centre, offset, hidden, faded, highlighted, selected, tiltAngle }: {
  part: PartInstance; centre: Vec3; offset: Vec3; hidden: boolean; faded: boolean; highlighted: boolean; selected: boolean; tiltAngle: number;
}) {
  const body = useMemo(() => bodyGeometry(part), [part]);
  const edges = useMemo(() => new THREE.EdgesGeometry(body, 20), [body]);
  const extras = useMemo(() => featureBoxes(part), [part]);
  const pos: Vec3 = [part.position[0] + offset[0], part.position[1] + offset[1], part.position[2] + offset[2]];
  const rot: [number, number, number] = [rad(part.rotation[0]), rad(part.rotation[1]), rad(part.rotation[2])];
  const color = selected ? SELECTED : highlighted ? HIGHLIGHT : colorFor(part.material);
  const opacity = faded ? 0.28 : part.material === "glass" ? 0.45 : 1;
  // three only recompiles a material's shader when it is created, so remount it
  // whenever transparency changes (e.g. a part becomes faded in step mode).
  const material = (c: string) => (
    <meshStandardMaterial
      key={opacity < 1 ? "transparent" : "opaque"}
      color={c}
      transparent={opacity < 1}
      opacity={opacity}
      depthWrite={opacity === 1}
      emissive={highlighted || selected ? color : "#000000"}
      emissiveIntensity={highlighted || selected ? 0.25 : 0}
      roughness={0.85}
      metalness={part.material === "brass" || part.material === "iron" ? 0.5 : 0}
    />
  );
  return (
    <group position={toModel(pos, centre)} rotation={rot} visible={!hidden}>
      {/* tilting parts pivot about their own length axis (local x) */}
      <group rotation={[rad(tiltAngle), 0, 0]}>
      <mesh geometry={body} userData={{ partId: part.id }}>{material(color)}</mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={faded ? "#B8B2A8" : "#5C3A12"} transparent opacity={faded ? 0.35 : 0.8} />
      </lineSegments>
      {extras.map((x, i) => (
        <mesh key={i} position={x.pos.map((v) => v * S) as [number, number, number]} userData={{ partId: part.id }}>
          <boxGeometry args={x.size.map((v) => v * S) as [number, number, number]} />
          {material(x.recess ? RECESS : color)}
        </mesh>
      ))}
      </group>
    </group>
  );
}

/**
 * Projects annotation points to view pixels after the camera moves each frame,
 * and hands them to the overlay only when something moved, so a still view
 * doesn't re-render.
 */
function Projector({ sets, model, centre, explode, twoStage, hiddenIds, layout, onChange }: {
  sets: AnnotationSet[]; model: AssemblyModel; centre: Vec3; explode: number; twoStage: boolean;
  hiddenIds?: Set<string>; layout: React.MutableRefObject<{ w: number; h: number }>;
  onChange: (s: ScreenAnnotations) => void;
}) {
  const { camera } = useThree();
  const last = useRef<number[]>([]);
  const byId = useMemo(() => new Map(model.parts.map((p) => [p.id, p])), [model]);
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const { w, h } = layout.current;
    camera.updateMatrixWorld();
    const sig: number[] = [];
    /** Screen point of a model point moved with a part's explode offset; null when behind the camera. */
    const toPx = (p: Vec3, o: Vec3): Pt | null => {
      v.set(...toScene([p[0] + o[0], p[1] + o[1], p[2] + o[2]], centre)).project(camera);
      if (v.z > 1 || v.z < -1) return null;
      const x = ((v.x + 1) / 2) * w, y = ((1 - v.y) / 2) * h;
      sig.push(x, y);
      return [x, y];
    };
    const offsetOf = (partId?: string): Vec3 | null => {
      if (!partId) return [0, 0, 0];
      const part = byId.get(partId);
      if (!part || hiddenIds?.has(partId)) return null;
      return explodeOffset(part, explode, twoStage);
    };
    const out: ScreenAnnotations = { dims: [], callouts: [], centre: toPx([centre[0], centre[1], centre[2]], [0, 0, 0]) ?? [w / 2, h / 2] };
    sets.forEach((set, si) => {
      set.dimensions.forEach((d, i) => {
        const opacity = rangeOpacity(d.range, explode);
        const o = opacity > 0 ? offsetOf(d.partId) : null;
        if (!o) return;
        const off = d.offset ?? [0, 0, 0];
        const p0 = toPx(d.from, o), p1 = toPx(d.to, o);
        const a = toPx([d.from[0] + off[0], d.from[1] + off[1], d.from[2] + off[2]], o);
        const b = toPx([d.to[0] + off[0], d.to[1] + off[1], d.to[2] + off[2]], o);
        if (!p0 || !p1 || !a || !b) return;
        sig.push(opacity);
        out.dims.push({ key: `${si}-${i}`, tone: set.tone, label: d.label, opacity, p0, p1, a, b });
      });
      set.callouts.forEach((c) => {
        const opacity = rangeOpacity(c.range, explode);
        const o = opacity > 0 ? offsetOf(c.partId) : null;
        const p = o && toPx(c.at, o);
        if (!p) return;
        sig.push(opacity);
        out.callouts.push({ key: `${si}-${c.id}`, label: c.label, detail: c.detail, opacity, p });
      });
    });
    const prev = last.current;
    const moved = prev.length !== sig.length || sig.some((x, i) => Math.abs(x - prev[i]) > 0.3);
    if (!moved) return;
    last.current = sig;
    onChange(out);
  });
  // a new set of annotations (toggle, step, selection) must redraw even if no point moved
  useEffect(() => { last.current = []; }, [sets]);
  return null;
}
