/**
 * Browser 3D viewer for an AssemblyModel, in plain three.js.
 *
 * The part geometry (board bodies, bevels, tenons/horns, recess inlays),
 * explode offsets, colours and camera presets follow the app's
 * AssemblyViewer (apps/mobile/src/components/model/AssemblyViewer.tsx) so a
 * sample looks the same on the website as in the app. Gestures come from
 * three's OrbitControls instead of React Native's PanResponder.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { boardMesh } from '@carpenters-mate/geometry-engine';
import type { ViewerModel } from '../lib/samples';

type Part = ViewerModel['parts'][number];
type Vec3 = [number, number, number];
type Preset = 'front' | 'back' | 'top' | 'iso' | 'detail';

const S = 0.001;
const FOV = 40;
const rad = (d: number) => (d * Math.PI) / 180;

export const MATERIAL_COLORS: Record<string, string> = {
  plywood: '#E2C08D', mdf: '#B7AE9F', pine: '#E9B465', oak: '#C49A63', sapele: '#9C5A3C', accoya: '#E8D6B5',
  glass: '#A9D3E8', brass: '#C9A227', iron: '#4A4A4F', steel: '#8A9099', beech: '#D9B98C', plastic: '#3A3A3F',
};
const colorFor = (m: string) => MATERIAL_COLORS[m] ?? '#CFC7BA';
const HIGHLIGHT = '#E07B1F';
const SELECTED = '#1565C0';
const RECESS = '#3B2A1A';

function explodeOffset(p: Part, s: number, twoStage: boolean): Vec3 {
  const s1 = twoStage ? Math.min(1, s * 2) : s;
  const s2 = twoStage ? Math.max(0, s * 2 - 1) : 0;
  const e2 = p.explode2 ?? [0, 0, 0];
  return [p.explode[0] * s1 + e2[0] * s2, p.explode[1] * s1 + e2[1] * s2, p.explode[2] * s1 + e2[2] * s2];
}

function bodyGeometry(part: Part): THREE.BufferGeometry {
  const L = part.size.length * S, W = part.size.width * S, T = part.size.thickness * S;
  const bevel = part.features.find((f) => f.type === 'bevel' && (f.face === 'face' || f.face === 'back'));
  if (!bevel) {
    // rebates, grooves and housings cut into the board (engine mesh, mm → m)
    const cut = boardMesh(part);
    if (!cut) return new THREE.BoxGeometry(L, W, T);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(cut.positions.map((v) => v * S), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(cut.normals, 3));
    return g;
  }
  const run = bevel.dims.width * S, drop = bevel.dims.depth * S;
  const sz = bevel.face === 'back' ? -1 : 1;
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2, -sz * T / 2);
  shape.lineTo(W / 2, -sz * T / 2);
  shape.lineTo(W / 2, sz * T / 2);
  shape.lineTo(-W / 2 + run, sz * T / 2);
  shape.lineTo(-W / 2, sz * (T / 2 - drop));
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: L, bevelEnabled: false });
  g.translate(0, 0, -L / 2);
  g.applyMatrix4(new THREE.Matrix4().set(0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1));
  return g;
}

type Box = { size: Vec3; pos: Vec3; recess: boolean };
function featureBoxes(part: Part): Box[] {
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const out: Box[] = [];
  const e = 0.6;
  // features already cut into the body (no bevel on the board) need no marker
  const cutIdx = new Set(part.features.some((f) => f.type === 'bevel' && (f.face === 'face' || f.face === 'back')) ? [] : boardMesh(part)?.cut ?? []);
  part.features.forEach((f, fi) => {
    if (cutIdx.has(fi)) return;
    const { length: fl, width: fw, depth: fd } = f.dims;
    const along = -L / 2 + (f.offset ?? (L - fl) / 2) + fl / 2;
    const across = f.across ?? 0;
    if (f.type === 'tenon' || f.type === 'horn') {
      const sx = f.face === 'end-left' ? -1 : 1;
      const w = f.type === 'horn' ? W * 0.9 : fw;
      const t = f.type === 'horn' ? T * 0.9 : fd;
      out.push({ size: [fl, w, t], pos: [sx * (L / 2 + fl / 2), 0, 0], recess: false });
      return;
    }
    if (f.type === 'bevel' || f.type === 'pocket') return;
    switch (f.face) {
      case 'edge-top':
      case 'edge-bottom': {
        const sy = f.face === 'edge-top' ? 1 : -1;
        const z = f.type === 'rebate' ? -T / 2 + fw / 2 : across;
        out.push({ size: [fl, e, Math.min(fw, T)], pos: [along, sy * (W / 2 + e / 2), z], recess: true });
        break;
      }
      case 'face':
      case 'back': {
        const sz = f.face === 'face' ? 1 : -1;
        out.push({ size: [fl, Math.min(fw, W), e], pos: [along, across, sz * (T / 2 + e / 2)], recess: true });
        break;
      }
      default: {
        const sx = f.face === 'end-left' ? -1 : 1;
        out.push({ size: [e, Math.min(fl, W), Math.min(fw, T)], pos: [sx * (L / 2 + e / 2), across, 0], recess: true });
      }
    }
  });
  return out;
}

interface PartView {
  part: Part;
  group: THREE.Group;
  materials: THREE.MeshStandardMaterial[];
  recessMaterials: THREE.MeshStandardMaterial[];
  edges: THREE.LineBasicMaterial;
}

export interface ViewerOptions {
  /** Keep the drawing buffer so the canvas can be copied to an image (print page). */
  preserveDrawingBuffer?: boolean;
  /** Turn mouse/touch controls off (still images). */
  interactive?: boolean;
  onSelect?: (part: Part | null) => void;
  background?: string;
}

export class AssemblyViewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls?: OrbitControls;
  private root = new THREE.Group();
  private views: PartView[] = [];
  private centre: Vec3;
  private halfDiag: number;
  private twoStage: boolean;
  private floor: THREE.Mesh;
  private explode = 0;
  private selectedId: string | null = null;
  private highlight = new Set<string>();
  private faded = new Set<string>();
  private hidden = new Set<string>();
  private anim?: { from: THREE.Vector3; to: THREE.Vector3; tFrom: THREE.Vector3; tTo: THREE.Vector3; t: number };
  private raf = 0;
  private dirty = true;

  constructor(private el: HTMLElement, readonly model: ViewerModel, private opts: ViewerOptions = {}) {
    const { width, height, depth } = model.overall;
    this.centre = [width / 2, height / 2, depth / 2];
    this.halfDiag = (Math.hypot(width, height, depth) * S) / 2;
    this.twoStage = model.parts.some((p) => p.explode2);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: !!opts.preserveDrawingBuffer });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // match @react-three/fiber's defaults so colours look as they do in the app
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(this.renderer.domElement);
    this.scene.background = new THREE.Color(opts.background ?? '#F7F4F0');

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.005, 100);
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.6);
    key.position.set(2, 4, 3);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-3, 2, -2);
    this.scene.add(key, fill);

    // Model space has +z towards the back; mirror so the front faces +z (see the app viewer).
    this.root.scale.set(1, 1, -1);
    this.scene.add(this.root);
    for (const p of model.parts) this.views.push(this.buildPart(p));

    const size = Math.max(width, height, depth) * S;
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(size * 6, size * 6), new THREE.MeshStandardMaterial({ color: '#FAF1E8' }));
    this.floor.rotation.x = -Math.PI / 2;
    this.scene.add(this.floor);

    if (opts.interactive !== false) {
      this.controls = new OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.minDistance = 0.05;
      this.controls.maxDistance = size * 8;
      this.controls.addEventListener('change', () => (this.dirty = true));
      this.controls.addEventListener('start', () => (this.anim = undefined));
      this.bindPicking();
    }

    new ResizeObserver(() => this.resize()).observe(el);
    this.resize();
    this.setPreset('iso', false);
    this.applyState();
    this.loop();
  }

  private buildPart(part: Part): PartView {
    const group = new THREE.Group();
    const body = bodyGeometry(part);
    const mat = () => new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: part.material === 'brass' || part.material === 'iron' ? 0.5 : 0 });
    const materials = [mat()];
    const recessMaterials: THREE.MeshStandardMaterial[] = [];
    const mesh = new THREE.Mesh(body, materials[0]);
    mesh.userData.partId = part.id;
    const inner = new THREE.Group();
    inner.add(mesh);
    const edges = new THREE.LineBasicMaterial({ color: '#5C3A12', transparent: true, opacity: 0.8 });
    inner.add(new THREE.LineSegments(new THREE.EdgesGeometry(body, 20), edges));
    for (const b of featureBoxes(part)) {
      const m = mat();
      (b.recess ? recessMaterials : materials).push(m);
      const x = new THREE.Mesh(new THREE.BoxGeometry(...(b.size.map((v) => v * S) as Vec3)), m);
      x.position.set(...(b.pos.map((v) => v * S) as Vec3));
      x.userData.partId = part.id;
      inner.add(x);
    }
    group.add(inner);
    group.rotation.set(rad(part.rotation[0]), rad(part.rotation[1]), rad(part.rotation[2]));
    this.root.add(group);
    return { part, group, materials, recessMaterials, edges };
  }

  private toModel(p: Vec3): Vec3 {
    return [(p[0] - this.centre[0]) * S, (p[1] - this.centre[1]) * S, (p[2] - this.centre[2]) * S];
  }

  /** Re-apply explode, step and selection state to every part. */
  private applyState() {
    let minY = 0;
    for (const v of this.views) {
      const { part } = v;
      const o = explodeOffset(part, this.explode, this.twoStage);
      minY = Math.min(minY, o[1]);
      v.group.position.set(...this.toModel([part.position[0] + o[0], part.position[1] + o[1], part.position[2] + o[2]]));
      v.group.visible = !this.hidden.has(part.id);
      const selected = this.selectedId === part.id;
      const hl = this.highlight.has(part.id);
      const faded = this.faded.has(part.id);
      const color = selected ? SELECTED : hl ? HIGHLIGHT : colorFor(part.material);
      const opacity = faded ? 0.28 : part.material === 'glass' ? 0.45 : 1;
      const set = (m: THREE.MeshStandardMaterial, c: string) => {
        m.color.set(c);
        const transparent = opacity < 1;
        if (m.transparent !== transparent) m.needsUpdate = true;
        m.transparent = transparent;
        m.opacity = opacity;
        m.depthWrite = !transparent;
        m.emissive.set(hl || selected ? color : '#000000');
        m.emissiveIntensity = hl || selected ? 0.25 : 0;
      };
      v.materials.forEach((m) => set(m, color));
      v.recessMaterials.forEach((m) => set(m, RECESS));
      v.edges.color.set(faded ? '#B8B2A8' : '#5C3A12');
      v.edges.opacity = faded ? 0.35 : 0.8;
    }
    this.floor.position.y = (-this.centre[1] + minY) * S - 0.001;
    this.dirty = true;
  }

  setExplode(s: number) {
    this.explode = s;
    this.applyState();
  }

  select(id: string | null) {
    this.selectedId = id;
    this.applyState();
    this.opts.onSelect?.(id ? this.model.parts.find((p) => p.id === id) ?? null : null);
  }

  /** Show the build up to step n (1-based); 0 or less shows the whole model. */
  showStep(n: number) {
    this.highlight.clear(); this.faded.clear(); this.hidden.clear();
    if (n > 0) {
      const steps = this.model.steps;
      // the step each part first appears in
      const first = new Map<string, number>();
      for (const s of steps) for (const id of s.adds) if (!first.has(id)) first.set(id, s.n);
      for (const [id, at] of first) {
        if (at < n) this.faded.add(id);
        else if (at === n) this.highlight.add(id);
        else this.hidden.add(id);
      }
      const step = steps.find((s) => s.n === n);
      if (step) this.setPreset(step.camera, true, step.focus);
    }
    this.applyState();
  }

  private fitDistance(r: number) {
    const aspect = this.camera.aspect;
    const half = rad(FOV / 2);
    const hHalf = Math.atan(Math.tan(half) * Math.max(0.1, aspect));
    return (r / Math.sin(Math.min(half, hHalf))) * 1.22;
  }

  setPreset(preset: Preset, animate = true, focus?: Vec3) {
    const r = this.fitDistance(this.halfDiag) * (1 + this.explode * 0.5);
    const o = {
      front: { theta: 0, phi: 82, radius: r },
      back: { theta: 180, phi: 75, radius: r },
      top: { theta: 0, phi: 8, radius: r },
      detail: { theta: 32, phi: 60, radius: r * 0.35 },
      iso: { theta: 35, phi: 66, radius: r },
    }[preset] ?? { theta: 35, phi: 66, radius: r };
    let target = new THREE.Vector3();
    if (focus) { const m = this.toModel(focus); target = new THREE.Vector3(m[0], m[1], -m[2]); }
    const th = rad(o.theta), ph = rad(o.phi);
    const pos = new THREE.Vector3(
      target.x + o.radius * Math.sin(ph) * Math.sin(th),
      target.y + o.radius * Math.cos(ph),
      target.z + o.radius * Math.sin(ph) * Math.cos(th),
    );
    const curTarget = this.controls?.target.clone() ?? new THREE.Vector3();
    if (!animate) {
      this.camera.position.copy(pos);
      this.controls?.target.copy(target);
      this.camera.lookAt(target);
      this.dirty = true;
      return;
    }
    this.anim = { from: this.camera.position.clone(), to: pos, tFrom: curTarget, tTo: target, t: 0 };
  }

  zoomBy(f: number) {
    const t = this.controls?.target ?? new THREE.Vector3();
    const d = this.camera.position.clone().sub(t).multiplyScalar(1 / f);
    this.anim = { from: this.camera.position.clone(), to: t.clone().add(d), tFrom: t.clone(), tTo: t.clone(), t: 0 };
  }

  private bindPicking() {
    const dom = this.renderer.domElement;
    let down: [number, number] | null = null;
    dom.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    dom.addEventListener('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      const r = dom.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(ndc, this.camera);
      const hit = ray.intersectObjects(this.root.children, true).find((h) => h.object.userData.partId && visible(h.object));
      const id = (hit?.object.userData.partId as string) ?? null;
      this.select(id === this.selectedId ? null : id);
    });
  }

  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (this.anim) {
      const a = this.anim;
      a.t = Math.min(1, a.t + 0.06);
      const k = 1 - Math.pow(1 - a.t, 3);
      this.camera.position.lerpVectors(a.from, a.to, k);
      const tgt = a.tFrom.clone().lerp(a.tTo, k);
      if (this.controls) this.controls.target.copy(tgt);
      this.camera.lookAt(tgt);
      if (a.t >= 1) this.anim = undefined;
      this.dirty = true;
    }
    if (this.controls?.update()) this.dirty = true;
    if (!this.dirty) return;
    const dist = this.camera.position.distanceTo(this.controls?.target ?? new THREE.Vector3());
    this.camera.near = Math.min(0.05, Math.max(0.0005, dist * 0.05));
    this.camera.far = Math.max(this.halfDiag * 40, dist * 10);
    this.camera.updateProjectionMatrix();
    this.renderer.render(this.scene, this.camera);
    this.dirty = false;
  };

  /** Render now and return a PNG data URL (needs preserveDrawingBuffer). */
  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.controls?.dispose();
    this.renderer.dispose();
  }
}

function visible(o: THREE.Object3D | null): boolean {
  for (let x = o; x; x = x.parent) if (!x.visible) return false;
  return true;
}
