import type { Feature, FeatureType, JoinMethod, Joint, PartInstance, TemplateSelect, Vec3 } from '@carpenters-mate/shared-types';
import { rotate, worldBox } from './assembly';

/** Labels for the join-method select. */
export const JOIN_LABELS: Record<JoinMethod, string> = {
  'mortise-tenon': 'Mortise & tenon',
  dowel: 'Dowels',
  'pocket-screw': 'Pocket screws',
  screw: 'Screws (plugged)',
};

/** A select letting the user choose how a kind of corner is joined. */
export function joinSelect(key: string, label: string, methods: JoinMethod[], def: JoinMethod): TemplateSelect {
  return { key, label, options: methods.map((m) => ({ value: m, label: JOIN_LABELS[m] })), default: def };
}

/** The chosen method if it is one of `methods`, else the default. */
export function pickJoin(value: string | undefined, methods: JoinMethod[], def: JoinMethod): JoinMethod {
  return methods.includes(value as JoinMethod) ? (value as JoinMethod) : def;
}

export type ButtMethod = Exclude<JoinMethod, 'mortise-tenon'>;

/** Dowel size for a rail of thickness `T` going into a post `postDepth` deep. */
export function dowelSize(T: number, postDepth: number): { diameter: number; length: number } {
  const diameter = T <= 22 ? 6 : T <= 36 ? 8 : 10;
  const std = diameter === 6 ? 30 : diameter === 8 ? 40 : 50;
  // half the dowel goes into the post; leave 3 mm of it behind the hole
  const length = Math.min(std, Math.floor((2 * (postDepth - 3)) / 5) * 5);
  return { diameter, length };
}

/** Pocket-hole screw length for a rail of thickness `T` (the usual jig settings). */
export function pocketScrewLength(T: number): number {
  return T <= 22 ? 32 : T <= 30 ? 38 : T <= 40 ? 50 : 63;
}

const SCREW_LENGTHS = [30, 40, 50, 60, 70, 80, 90, 100, 120];

/** Wood screw through a post into a rail end: counterbored for a plug, about 35 mm into the end grain. */
export function throughScrewSize(T: number, postDepth: number): { gauge: number; length: number; counterbore: number } {
  const gauge = T < 30 ? 4 : 5;
  const counterbore = Math.min(10, Math.round(postDepth / 3));
  const need = postDepth - counterbore + 35;
  const length = SCREW_LENGTHS.find((l) => l >= need) ?? SCREW_LENGTHS[SCREW_LENGTHS.length - 1];
  return { gauge, length, counterbore };
}

/** How many fixings go across a joint `W` mm wide. */
export function fixingCount(method: ButtMethod, W: number): number {
  if (method === 'pocket-screw' && W < 50) return 1;
  if (W < 110) return 2;
  return Math.max(2, Math.min(8, Math.round(W / 150) + 1));
}

/** Centres of `n` fixings spread across [a, b]. */
function spread(a: number, b: number, n: number): number[] {
  const W = b - a;
  if (n === 1) return [a + W / 2];
  const inset = W <= 100 ? W * 0.25 : 40;
  return Array.from({ length: n }, (_, k) => a + inset + (k * (W - 2 * inset)) / (n - 1));
}

/** Inverse of `rotate`: world direction back into the part's local frame. */
function unrotate(v: Vec3, [ax, ay, az]: Vec3): Vec3 {
  return rotate(rotate(rotate(v, [-ax, 0, 0]), [0, -ay, 0]), [0, 0, -az]);
}

const dominant = (v: Vec3) => [0, 1, 2].reduce((best, i) => (Math.abs(v[i]) > Math.abs(v[best]) ? i : best), 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * A recess feature cut into `part` at a world point on its surface, opening
 * towards the world direction `outward`. Works out which face that is and
 * where along / across it the feature sits, whatever the part's orientation.
 */
export function featureAt(part: PartInstance, type: FeatureType, centre: Vec3, outward: Vec3, dims: Feature['dims'], note?: string): Feature {
  const local = unrotate([centre[0] - part.position[0], centre[1] - part.position[1], centre[2] - part.position[2]], part.rotation);
  const n = unrotate(outward, part.rotation);
  const axis = dominant(n);
  const pos = n[axis] > 0;
  const face: Feature['face'] = axis === 0 ? (pos ? 'end-right' : 'end-left') : axis === 1 ? (pos ? 'edge-top' : 'edge-bottom') : pos ? 'face' : 'back';
  const f: Feature = { type, face, dims, ...(note ? { note } : {}) };
  if (axis === 0) return { ...f, across: r1(local[1]) };
  return { ...f, offset: r1(local[0] + part.size.length / 2 - dims.length / 2), across: r1(axis === 1 ? local[2] : local[1]) };
}

export interface ButtCorner {
  /** Joint id. */
  id: string;
  /** The part whose end meets the post. Its length may run along any world axis (rails along X, muntins along Y). */
  rail: PartInstance;
  /** The stile, side or rail the rail end meets. */
  post: PartInstance;
  /** Which end of the rail meets the post: the low end along its length axis ('left', i.e. -X or -Y) or the high end ('right'). */
  end: 'left' | 'right';
  /** Side of the rail (along its thickness) that pocket holes go in: +1 or -1 on that world axis. */
  hidden: 1 | -1;
  /**
   * Keep dowels and screws out of this much of the rail's thickness, measured
   * from its low face (e.g. a deep glazing rebate): they go in the middle of
   * the timber behind it. Defaults to 0 (middle of the thickness).
   */
  clearFront?: number;
}

/** Euler XYZ rotation (degrees) that turns a part's local +X onto the world direction `u` (unit vector). */
function rotationAlong(u: Vec3): Vec3 {
  const deg = (r: number) => (r * 180) / Math.PI;
  const tidy = (n: number) => (Math.abs(n) < 1e-9 ? 0 : n);
  return [0, tidy(deg(Math.atan2(-u[2], u[0]))), tidy(deg(Math.asin(Math.max(-1, Math.min(1, u[1])))))];
}

/** World axes of a rail's length, width and thickness, and the geometry where its `end` meets `post`. */
function cornerFrame(c: Omit<ButtCorner, 'hidden'>) {
  const { rail, post } = c;
  const rb = worldBox(rail), pb = worldBox(post);
  const lDir = rotate([1, 0, 0], rail.rotation);
  const lAxis = dominant(lDir);
  const tAxis = dominant(rotate([0, 0, 1], rail.rotation));
  const wAxis = 3 - lAxis - tAxis;
  const dir = c.end === 'right' ? 1 : -1;
  const jx = c.end === 'right' ? rb.max[lAxis] : rb.min[lAxis];
  const postDepth = pb.max[lAxis] - pb.min[lAxis];
  const tMid = (rb.min[tAxis] + (c.clearFront ?? 0) + rb.max[tAxis]) / 2;
  // keep fixings within the part of the rail end that actually meets the post
  const w0 = Math.max(rb.min[wAxis], pb.min[wAxis]), w1 = Math.min(rb.max[wAxis], pb.max[wAxis]);
  const pt = (x: number, w: number, t: number): Vec3 => {
    const v: Vec3 = [0, 0, 0];
    v[lAxis] = x;
    v[wAxis] = w;
    v[tAxis] = t;
    return v;
  };
  const along = (s: number): Vec3 => { const v: Vec3 = [0, 0, 0]; v[lAxis] = s; return v; };
  const across = (s: number): Vec3 => { const v: Vec3 = [0, 0, 0]; v[tAxis] = s; return v; };
  // the rail's local end face that points along `dir` in the world
  const endFace: Feature['face'] = (lDir[lAxis] > 0) === (dir > 0) ? 'end-right' : 'end-left';
  return { rb, lAxis, tAxis, wAxis, dir, jx, postDepth, tMid, w0, w1, pt, along, across, endFace };
}

/**
 * Join a rail end to a post with dowels, pocket screws or plugged screws.
 * Returns the joint and its fixings (hardware parts placed in 3D), and cuts
 * the matching holes into the rail and post (mutates their features).
 */
export function buttJoin(method: ButtMethod, c: ButtCorner): { joint: Joint; fixings: PartInstance[] } {
  const { rail, post } = c;
  const { rb, tAxis, dir, jx, postDepth, tMid, w0, w1, pt, along, across } = cornerFrame(c);
  const T = rail.size.thickness;
  const n = fixingCount(method, w1 - w0);
  const ws = spread(w0, w1, n);
  const where = `${rail.name} to ${post.name}`;
  // dowels and screws lie along the rail's length axis
  const lengthwise = rotationAlong(along(1));
  const hw = (k: number, kind: string, spec: string, specName: string, material: string, size: PartInstance['size'], position: Vec3, rotation: Vec3, notes: string): PartInstance => ({
    id: `${c.id}-${kind}-${k + 1}`, partSpecId: spec, specName, name: `${specName.replace(/s\b.*/, '')} ${k + 1}, ${where}`,
    category: 'hardware', material, size, position, rotation, features: [], group: rail.group,
    explode: [...rail.explode] as Vec3, ...(rail.explode2 ? { explode2: [...rail.explode2] as Vec3 } : {}), notes,
  });
  const fixings: PartInstance[] = [];

  if (method === 'dowel') {
    const { diameter: d, length: L } = dowelSize(T, postDepth);
    ws.forEach((w, k) => {
      const p = pt(jx, w, tMid);
      fixings.push(hw(k, 'dowel', `dowel-${d}x${L}`, `Dowels ${d} × ${L} mm`, 'beech', { length: L, width: d, thickness: d }, p, lengthwise, 'Fluted beech dowel, glued'));
      rail.features.push(featureAt(rail, 'hole', p, along(dir), { length: d, width: d, depth: L / 2 + 1 }, 'Dowel hole'));
      post.features.push(featureAt(post, 'hole', p, along(-dir), { length: d, width: d, depth: L / 2 + 1 }, 'Dowel hole'));
    });
    return { joint: { id: c.id, type: 'dowel', parts: [rail.id, post.id], dims: { diameter: d, length: L, count: n }, fixings: fixings.map((f) => f.id) }, fixings };
  }

  if (method === 'screw') {
    const { gauge: g, length: S, counterbore: cb } = throughScrewSize(T, postDepth);
    const head = jx + dir * (postDepth - cb);
    ws.forEach((w, k) => {
      fixings.push(hw(k, 'screw', `screw-${g}x${S}`, `Wood screws ${g.toFixed(1)} × ${S} mm`, 'steel', { length: S, width: g, thickness: g }, pt(head - (dir * S) / 2, w, tMid), lengthwise, 'Through the post into the rail end, counterbored and plugged'));
      rail.features.push(featureAt(rail, 'hole', pt(jx, w, tMid), along(dir), { length: g, width: g, depth: S - (postDepth - cb) + 1 }, 'Screw pilot hole'));
      post.features.push(featureAt(post, 'hole', pt(jx + dir * postDepth, w, tMid), along(dir), { length: 10, width: 10, depth: postDepth }, `Counterbored screw hole, ${cb} mm plug`));
    });
    return { joint: { id: c.id, type: 'screw', parts: [rail.id, post.id], dims: { gauge: g, length: S, count: n, counterbore: cb }, fixings: fixings.map((f) => f.id) }, fixings };
  }

  // pocket screws: driven at an angle from a pocket in the hidden face, out of the rail end into the post
  const L = pocketScrewLength(T);
  const g = 4;
  const q = Math.min(L * 0.45, (postDepth - 4) / Math.cos(Math.PI / 12)); // length beyond the rail end
  const room = T / 2 - g / 2 - 1; // the head must stay inside the rail
  const a = Math.min(Math.PI / 12, Math.asin(Math.min(1, room / (L - q))));
  const ux = dir * Math.cos(a), ut = -c.hidden * Math.sin(a); // head → tip
  // a screw is symmetric end to end, so orient it pointing along +length
  const u = pt(dir * ux, 0, dir * ut);
  const rotation = rotationAlong(u);
  const pocketLen = Math.round((L - q) * Math.cos(a) + 12);
  const surface = c.hidden > 0 ? rb.max[tAxis] : rb.min[tAxis];
  const span = Math.ceil(L * Math.sin(a) + g);
  ws.forEach((w, k) => {
    const s = q - L / 2;
    const centre = pt(jx + ux * s, w, tMid + ut * s);
    fixings.push(hw(k, 'pocket-screw', `pocket-screw-${L}`, `Pocket screws ${L} mm`, 'steel', { length: L, width: g, thickness: g }, centre, rotation, 'Coarse-thread pocket-hole screw'));
    rail.features.push(featureAt(rail, 'hole', pt(jx - (dir * pocketLen) / 2, w, surface), across(c.hidden), { length: pocketLen, width: 10, depth: Math.round(T * 0.7) }, 'Pocket hole'));
    post.features.push(featureAt(post, 'hole', pt(jx, w, tMid - (c.hidden * q * Math.sin(a)) / 2), along(-dir), { length: span, width: span, depth: Math.ceil(q * Math.cos(a) + g) }, 'Pocket screw pilot'));
  });
  return { joint: { id: c.id, type: 'pocket-screw', parts: [rail.id, post.id], dims: { count: n, length: L }, fixings: fixings.map((f) => f.id) }, fixings };
}

/** Size of a tenon: `length` out of the rail end, `width` across the rail's width, `thickness` across its thickness. */
export interface TenonSize {
  length: number;
  width: number;
  thickness: number;
  /** Note on the mortise, e.g. "Through mortise, wedged". */
  note?: string;
}

/**
 * Tenon a rail end into a post: adds the tenon to the rail end and the
 * matching mortise to the post (mutates their features). The tenon is
 * centred on the rail end where it meets the post.
 */
export function tenonJoin(c: Omit<ButtCorner, 'hidden'>, tenon: TenonSize): Joint {
  const { rail, post } = c;
  const { dir, jx, tMid, w0, w1, pt, along, endFace } = cornerFrame(c);
  rail.features.push({ type: 'tenon', face: endFace, dims: { length: tenon.length, width: tenon.width, depth: tenon.thickness } });
  post.features.push(featureAt(post, 'mortise', pt(jx, (w0 + w1) / 2, tMid), along(-dir), { length: tenon.width, width: tenon.thickness, depth: tenon.length }, tenon.note));
  return { id: c.id, type: 'mortise-tenon', parts: [rail.id, post.id], dims: { tenonLength: tenon.length, tenonWidth: tenon.width, tenonThickness: tenon.thickness } };
}

/**
 * One frame corner made with the chosen method: a mortise and tenon, or a
 * butt joint with dowels or screws. The shared building block for frames
 * (face frames, shutter panels, doors).
 */
export function joinCorner(method: JoinMethod, c: ButtCorner, tenon: TenonSize): { joint: Joint; fixings: PartInstance[] } {
  if (method === 'mortise-tenon') return { joint: tenonJoin(c, tenon), fixings: [] };
  return buttJoin(method, c);
}

/** Wording for build steps that cut and assemble a frame with the chosen method. */
export function joinWording(method: JoinMethod, opts: { tenonLength?: number; T: number; postDepth: number; railWidth: number }): {
  cutTitle: string; cutTools: string[]; cutTip: string; assembleTools: string[]; assembleTip: string; shoulderNote: string;
} {
  const { T, postDepth, railWidth } = opts;
  switch (method) {
    case 'mortise-tenon': {
      const tl = opts.tenonLength ?? 0;
      return {
        cutTitle: 'Cut the mortises and tenons',
        cutTools: ['Mortise gauge', 'Mortise chisel', 'Tenon saw'],
        cutTip: `Tenons are a third of the thickness (${Math.round(T / 3)} mm) and ${tl} mm long. Cut the mortises first, then fit each tenon to its mortise.`,
        assembleTools: ['Sash cramps', 'Wedges', 'Glue'],
        assembleTip: 'Glue and wedge the tenons, then check the diagonals before the glue grabs.',
        shoulderNote: ` (+${tl} tenon each end)`,
      };
    }
    case 'dowel': {
      const { diameter: d, length: L } = dowelSize(T, postDepth);
      return {
        cutTitle: 'Cut the rails and drill the dowel holes',
        cutTools: ['Dowel jig', `${d} mm brad-point bit`, 'Depth stop'],
        cutTip: `Rails are cut to the shoulder length: no tenons. ${fixingCount('dowel', railWidth)} × ${d} mm dowels per corner, holes ${L / 2 + 1} mm deep in each part. Mark rail and stile together so the holes line up.`,
        assembleTools: ['Sash cramps', 'Glue', `${d} × ${L} mm fluted dowels`],
        assembleTip: 'Glue the holes and dowels, cramp up, then check the diagonals before the glue grabs.',
        shoulderNote: ' (cut to shoulder length)',
      };
    }
    case 'pocket-screw': {
      const L = pocketScrewLength(T);
      return {
        cutTitle: 'Cut the rails and drill the pocket holes',
        cutTools: ['Pocket-hole jig', 'Stepped pocket-hole bit', 'Square'],
        cutTip: `Rails are cut to the shoulder length: no tenons. Set the jig for ${T} mm stock and drill ${fixingCount('pocket-screw', railWidth)} pocket hole(s) in the back face at each rail end.`,
        assembleTools: ['Face clamp', 'Drill/driver', `${L} mm pocket screws`, 'Glue'],
        assembleTip: 'Clamp each corner flush across the face before driving the screws so the joint cannot slip.',
        shoulderNote: ' (cut to shoulder length)',
      };
    }
    case 'screw': {
      const { gauge: g, length: S, counterbore: cb } = throughScrewSize(T, postDepth);
      return {
        cutTitle: 'Cut the rails and drill for the screws',
        cutTools: ['Countersink / counterbore bit', `${g} mm pilot bit`, 'Plug cutter'],
        cutTip: `Rails are cut to the shoulder length: no tenons. Counterbore the stiles ${cb} mm deep for plugs and pilot-drill into the rail ends.`,
        assembleTools: ['Sash cramps', 'Drill/driver', `${g.toFixed(1)} × ${S} mm wood screws`, 'Glue', 'Flush-cut saw'],
        assembleTip: 'Glue the end grain, cramp, drive the screws, then glue in the plugs and trim them flush.',
        shoulderNote: ' (cut to shoulder length)',
      };
    }
  }
}
