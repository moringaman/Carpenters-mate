import React, { useMemo, useRef, useImperativeHandle, forwardRef } from "react";
import { View, PanResponder, StyleSheet, LayoutChangeEvent, GestureResponderEvent } from "react-native";
import { Canvas, useFrame, useThree } from "@react-three/fiber/native";
import * as THREE from "three";
import type { AssemblyModel, CameraPreset, Dimension, Feature, PartInstance, Vec3 } from "@carpenters-mate/shared-types";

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
};
export const colorFor = (material: string) => MATERIAL_COLORS[material] ?? "#CFC7BA";

const HIGHLIGHT = "#E07B1F";
const SELECTED = "#1565C0";
const RECESS = "#3B2A1A";

/** Orbit state: azimuth (deg, 0 = looking at the front), polar (deg from straight down), radius (m), look-at point (scene units). */
type Orbit = { theta: number; phi: number; radius: number; target: [number, number, number] };

export function presetOrbit(preset: CameraPreset, size: number, target: [number, number, number] = [0, 0, 0]): Orbit {
  const r = size * 3;
  switch (preset) {
    case "front": return { theta: 0, phi: 82, radius: r, target };
    case "back": return { theta: 180, phi: 75, radius: r, target };
    case "top": return { theta: 0, phi: 8, radius: r, target };
    case "detail": return { theta: 32, phi: 60, radius: r * 0.3, target };
    case "iso":
    default: return { theta: 35, phi: 66, radius: r, target };
  }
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

export type ViewerHandle = { setPreset: (p: CameraPreset, focus?: Vec3) => void };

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
  dimensions?: Dimension[];
  onSelect?: (id: string | null) => void;
  /** Angle (degrees) applied to parts flagged `tilt`, e.g. louvres: 0 = open. */
  tiltAngle?: number;
};

export const AssemblyViewer = forwardRef<ViewerHandle, Props>(function AssemblyViewer(props, ref) {
  const { model } = props;
  const centre: Vec3 = [model.overall.width / 2, model.overall.height / 2, model.overall.depth / 2];
  const size = Math.max(model.overall.width, model.overall.height, model.overall.depth) * S;
  const twoStage = useMemo(() => model.parts.some((p) => p.explode2), [model]);

  const target = useRef<Orbit>(presetOrbit("iso", size));
  const layout = useRef({ w: 1, h: 1 });
  const bridge = useRef<{ camera?: THREE.Camera; group?: THREE.Group }>({});

  useImperativeHandle(ref, () => ({
    setPreset: (p, focus) => { target.current = presetOrbit(p, size, focus ? toScene(focus, centre) : [0, 0, 0]); },
  }), [size, centre[0], centre[1], centre[2]]);

  const pick = (x: number, y: number) => {
    const { camera, group } = bridge.current;
    if (!camera || !group) return;
    const ndc = new THREE.Vector2((x / layout.current.w) * 2 - 1, -(y / layout.current.h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(group.children, true).filter((h) => isVisible(h.object) && h.object.userData.partId);
    props.onSelect?.(hits.length ? (hits[0].object.userData.partId as string) : null);
  };

  // One-finger drag orbits, two-finger pinch zooms, a short tap picks a part.
  const gesture = useRef({ x: 0, y: 0, dist: 0, moved: false, start: { ...target.current } });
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
      g.moved = false; g.dist = 0; g.start = { ...target.current };
    },
    onPanResponderMove: (e, s) => {
      const g = gesture.current;
      const touches = e.nativeEvent.touches;
      if (touches.length >= 2) {
        const d = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
        if (!g.dist) { g.dist = d; g.start = { ...target.current }; }
        target.current = { ...target.current, radius: Math.min(size * 6, Math.max(size * 0.15, g.start.radius * (g.dist / d))) };
        g.moved = true;
        return;
      }
      if (Math.abs(s.dx) + Math.abs(s.dy) > 6) g.moved = true;
      if (g.dist) return; // finishing a pinch
      target.current = {
        ...target.current,
        theta: g.start.theta - s.dx * 0.35,
        phi: Math.min(175, Math.max(5, g.start.phi - s.dy * 0.35)),
      };
    },
    onPanResponderRelease: () => {
      const g = gesture.current;
      if (!g.moved) pick(g.x, g.y);
    },
  }), [size]);

  const onLayout = (e: LayoutChangeEvent) => {
    layout.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
  };

  // Keep the floor under the lowest exploded part.
  const floorY = (-centre[1] + Math.min(0, ...model.parts.map((p) => explodeOffset(p, props.explode, twoStage)[1]))) * S;

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} {...responder.panHandlers}>
      <Canvas camera={{ fov: 40, near: 0.005, far: 100, position: [0, 0, size * 2] }} style={{ flex: 1 }}>
        <color attach="background" args={["#F3F0EB"]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[2, 4, 3]} intensity={1.6} />
        <directionalLight position={[-3, 2, -2]} intensity={0.5} />
        <CameraRig target={target} bridge={bridge} explode={props.explode} size={size} />
        <Scene {...props} centre={centre} bridge={bridge} twoStage={twoStage} />
        <Floor y={floorY} size={size} />
      </Canvas>
    </View>
  );
});

function isVisible(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}

function CameraRig({ target, bridge, explode, size }: { target: React.MutableRefObject<Orbit>; bridge: React.MutableRefObject<{ camera?: THREE.Camera }>; explode: number; size: number }) {
  const { camera } = useThree();
  const cur = useRef<Orbit>({ ...target.current, target: [...target.current.target] as [number, number, number] });
  bridge.current.camera = camera;
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 6);
    const t = target.current, c = cur.current;
    // shortest way round for azimuth
    const dTheta = ((t.theta - c.theta + 540) % 360) - 180;
    c.theta += dTheta * k;
    c.phi += (t.phi - c.phi) * k;
    // pull back as the model explodes so parts stay in view (not for close-ups)
    const pull = t.radius < size * 1.5 ? 1 + explode * 0.3 : 1 + explode * 0.5;
    c.radius += (t.radius * pull - c.radius) * k;
    for (let i = 0; i < 3; i++) c.target[i] += (t.target[i] - c.target[i]) * k;
    const th = rad(c.theta), ph = rad(c.phi);
    camera.position.set(
      c.target[0] + c.radius * Math.sin(ph) * Math.sin(th),
      c.target[1] + c.radius * Math.cos(ph),
      c.target[2] + c.radius * Math.sin(ph) * Math.cos(th),
    );
    camera.lookAt(c.target[0], c.target[1], c.target[2]);
  });
  return null;
}

function Floor({ y, size }: { y: number; size: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, y - 0.001, 0]}>
      <planeGeometry args={[size * 6, size * 6]} />
      <meshStandardMaterial color="#E6E0D6" />
    </mesh>
  );
}

function Scene(props: Props & { centre: Vec3; bridge: React.MutableRefObject<{ group?: THREE.Group }>; twoStage: boolean }) {
  const { model, explode, selectedId, highlightIds, fadedIds, hiddenIds, dimensions, centre, bridge, twoStage, tiltAngle = 0 } = props;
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
      <group scale={MIRROR}>
        {dimensions?.map((d, i) => <DimensionLine key={i} dim={d} centre={centre} />)}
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
  if (!bevel) return new THREE.BoxGeometry(L, W, T);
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
  for (const f of part.features) {
    const { length: fl, width: fw, depth: fd } = f.dims;
    const along = -L / 2 + (f.offset ?? (L - fl) / 2) + fl / 2;
    const across = f.across ?? 0;
    if (f.type === "tenon" || f.type === "horn") {
      const sx = f.face === "end-left" ? -1 : 1;
      const w = f.type === "horn" ? W * 0.9 : fw;
      const t = f.type === "horn" ? T * 0.9 : fd;
      out.push({ size: [fl, w, t], pos: [sx * (L / 2 + fl / 2), 0, 0], recess: false });
      continue;
    }
    // pockets are filled by their pocket piece; bevels shape the body instead
    if (f.type === "bevel" || f.type === "pocket") continue;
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
  }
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

function DimensionLine({ dim, centre }: { dim: Dimension; centre: Vec3 }) {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([...toModel(dim.from, centre), ...toModel(dim.to, centre)], 3));
    return g;
  }, [dim, centre[0], centre[1], centre[2]]);
  return (
    <lineSegments geometry={geom}>
      <lineBasicMaterial color={HIGHLIGHT} />
    </lineSegments>
  );
}
