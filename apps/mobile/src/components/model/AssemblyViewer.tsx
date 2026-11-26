import React, { useMemo, useRef, useImperativeHandle, forwardRef } from "react";
import { View, PanResponder, StyleSheet, LayoutChangeEvent, GestureResponderEvent } from "react-native";
import { Canvas, useFrame, useThree } from "@react-three/fiber/native";
import * as THREE from "three";
import type { AssemblyModel, CameraPreset, Dimension, PartInstance, Vec3 } from "@carpenters-mate/shared-types";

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
};
export const colorFor = (material: string) => MATERIAL_COLORS[material] ?? "#CFC7BA";

const HIGHLIGHT = "#E07B1F";
const SELECTED = "#1565C0";

/** Orbit state: azimuth (deg, 0 = looking at the front), polar (deg from straight down), radius (m). */
type Orbit = { theta: number; phi: number; radius: number };

export function presetOrbit(preset: CameraPreset, size: number): Orbit {
  const r = size * 3;
  switch (preset) {
    case "front": return { theta: 0, phi: 82, radius: r };
    case "back": return { theta: 180, phi: 75, radius: r };
    case "top": return { theta: 0, phi: 8, radius: r };
    case "detail": return { theta: 30, phi: 62, radius: r * 0.65 };
    case "iso":
    default: return { theta: 35, phi: 66, radius: r };
  }
}

/**
 * Model space is x right, y up, z towards the back (front at z = 0).
 * three.js cameras look down -z, so flip z to put the front of the piece
 * towards a camera at +z. A z-mirror turns Euler XYZ (a, b, c) into (-a, -b, c).
 */
function toScene(p: Vec3, centre: Vec3): [number, number, number] {
  return [(p[0] - centre[0]) * S, (p[1] - centre[1]) * S, -(p[2] - centre[2]) * S];
}
const rad = (d: number) => (d * Math.PI) / 180;

export type ViewerHandle = { setPreset: (p: CameraPreset) => void };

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
};

export const AssemblyViewer = forwardRef<ViewerHandle, Props>(function AssemblyViewer(props, ref) {
  const { model } = props;
  const centre: Vec3 = [model.overall.width / 2, model.overall.height / 2, model.overall.depth / 2];
  const size = Math.max(model.overall.width, model.overall.height, model.overall.depth) * S;

  const target = useRef<Orbit>(presetOrbit("iso", size));
  const layout = useRef({ w: 1, h: 1 });
  const bridge = useRef<{ camera?: THREE.Camera; group?: THREE.Group }>({});

  useImperativeHandle(ref, () => ({
    setPreset: (p) => { target.current = presetOrbit(p, size); },
  }), [size]);

  const pick = (x: number, y: number) => {
    const { camera, group } = bridge.current;
    if (!camera || !group) return;
    const ndc = new THREE.Vector2((x / layout.current.w) * 2 - 1, -(y / layout.current.h) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(group.children, true).filter((h) => h.object.visible && h.object.userData.partId);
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
        target.current = { ...target.current, radius: Math.min(size * 6, Math.max(size * 0.5, g.start.radius * (g.dist / d))) };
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

  return (
    <View style={StyleSheet.absoluteFill} onLayout={onLayout} {...responder.panHandlers}>
      <Canvas camera={{ fov: 40, near: 0.01, far: 100, position: [0, 0, size * 2] }} style={{ flex: 1 }}>
        <color attach="background" args={["#F3F0EB"]} />
        <ambientLight intensity={0.75} />
        <directionalLight position={[2, 4, 3]} intensity={1.6} />
        <directionalLight position={[-3, 2, -2]} intensity={0.5} />
        <CameraRig target={target} bridge={bridge} explode={props.explode} />
        <Scene {...props} centre={centre} bridge={bridge} />
        <Floor y={(-centre[1] + Math.min(0, ...model.parts.map((p) => p.explode[1])) * props.explode) * S} size={size} />
      </Canvas>
    </View>
  );
});

function CameraRig({ target, bridge, explode }: { target: React.MutableRefObject<Orbit>; bridge: React.MutableRefObject<{ camera?: THREE.Camera }>; explode: number }) {
  const { camera } = useThree();
  const cur = useRef<Orbit>({ ...target.current });
  bridge.current.camera = camera;
  useFrame((_, dt) => {
    const k = Math.min(1, dt * 7);
    const t = target.current, c = cur.current;
    // shortest way round for azimuth
    const dTheta = ((t.theta - c.theta + 540) % 360) - 180;
    c.theta += dTheta * k; c.phi += (t.phi - c.phi) * k; // pull back as the model explodes so parts stay in view
    c.radius += (t.radius * (1 + explode * 0.9) - c.radius) * k;
    const th = rad(c.theta), ph = rad(c.phi);
    camera.position.set(c.radius * Math.sin(ph) * Math.sin(th), c.radius * Math.cos(ph), c.radius * Math.sin(ph) * Math.cos(th));
    camera.lookAt(0, 0, 0);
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

function Scene(props: Props & { centre: Vec3; bridge: React.MutableRefObject<{ group?: THREE.Group }> }) {
  const { model, explode, selectedId, highlightIds, fadedIds, hiddenIds, dimensions, centre, bridge } = props;
  return (
    <>
      <group ref={(g) => { if (g) bridge.current.group = g; }}>
        {model.parts.map((p) => (
          <PartMesh
            key={p.id}
            part={p}
            centre={centre}
            explode={explode}
            hidden={!!hiddenIds?.has(p.id)}
            faded={!!fadedIds?.has(p.id)}
            highlighted={!!highlightIds?.has(p.id)}
            selected={selectedId === p.id}
          />
        ))}
      </group>
      {dimensions?.map((d, i) => <DimensionLine key={i} dim={d} centre={centre} />)}
    </>
  );
}

function PartMesh({ part, centre, explode, hidden, faded, highlighted, selected }: {
  part: PartInstance; centre: Vec3; explode: number; hidden: boolean; faded: boolean; highlighted: boolean; selected: boolean;
}) {
  const { length, width, thickness } = part.size;
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(length * S, width * S, thickness * S)), [length, width, thickness]);
  const pos: Vec3 = [
    part.position[0] + part.explode[0] * explode,
    part.position[1] + part.explode[1] * explode,
    part.position[2] + part.explode[2] * explode,
  ];
  const rot: [number, number, number] = [-rad(part.rotation[0]), -rad(part.rotation[1]), rad(part.rotation[2])];
  const color = selected ? SELECTED : highlighted ? HIGHLIGHT : colorFor(part.material);
  const opacity = faded ? 0.28 : part.material === "glass" ? 0.45 : 1;
  return (
    <group position={toScene(pos, centre)} rotation={rot} visible={!hidden}>
      <mesh userData={{ partId: part.id }}>
        <boxGeometry args={[length * S, width * S, thickness * S]} />
        <meshStandardMaterial
          color={color}
          transparent={opacity < 1}
          opacity={opacity}
          depthWrite={opacity === 1}
          emissive={highlighted || selected ? color : "#000000"}
          emissiveIntensity={highlighted || selected ? 0.25 : 0}
          roughness={0.85}
        />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={faded ? "#B8B2A8" : "#5C3A12"} transparent opacity={faded ? 0.35 : 0.8} />
      </lineSegments>
    </group>
  );
}

function DimensionLine({ dim, centre }: { dim: Dimension; centre: Vec3 }) {
  const geom = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([...toScene(dim.from, centre), ...toScene(dim.to, centre)], 3));
    return g;
  }, [dim, centre[0], centre[1], centre[2]]);
  return (
    <lineSegments geometry={geom}>
      <lineBasicMaterial color={HIGHLIGHT} />
    </lineSegments>
  );
}
