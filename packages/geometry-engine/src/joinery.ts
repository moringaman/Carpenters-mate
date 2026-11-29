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
  /** The part whose end butts against the post (its length must run along world X). */
  rail: PartInstance;
  /** The stile or side the rail end meets. */
  post: PartInstance;
  /** Which end of the rail meets the post: world -X (left) or +X (right). */
  end: 'left' | 'right';
  /** Side of the rail (along its thickness) that pocket holes go in: +1 or -1 on that world axis. */
  hidden: 1 | -1;
}

/**
 * Join a rail end to a post with dowels, pocket screws or plugged screws.
 * Returns the joint and its fixings (hardware parts placed in 3D), and cuts
 * the matching holes into the rail and post (mutates their features).
 */
export function buttJoin(method: ButtMethod, c: ButtCorner): { joint: Joint; fixings: PartInstance[] } {
  const { rail, post } = c;
  const rb = worldBox(rail), pb = worldBox(post);
  if (dominant(rotate([1, 0, 0], rail.rotation)) !== 0) throw new Error(`buttJoin: ${rail.id} must run along X`);
  const tAxis = dominant(rotate([0, 0, 1], rail.rotation));
  const wAxis = tAxis === 1 ? 2 : 1;
  const dir = c.end === 'right' ? 1 : -1;
  const jx = c.end === 'right' ? rb.max[0] : rb.min[0];
  const postDepth = pb.max[0] - pb.min[0];
  const T = rail.size.thickness;
  const tMid = (rb.min[tAxis] + rb.max[tAxis]) / 2;
  const pt = (x: number, w: number, t: number): Vec3 => {
    const v: Vec3 = [x, 0, 0];
    v[wAxis] = w;
    v[tAxis] = t;
    return v;
  };
  const along = (s: number): Vec3 => [s, 0, 0];
  const across = (s: number): Vec3 => { const v: Vec3 = [0, 0, 0]; v[tAxis] = s; return v; };
  // keep fixings within the part of the rail end that actually meets the post
  const w0 = Math.max(rb.min[wAxis], pb.min[wAxis]), w1 = Math.min(rb.max[wAxis], pb.max[wAxis]);
  const n = fixingCount(method, w1 - w0);
  const ws = spread(w0, w1, n);
  const where = `${rail.name} to ${post.name}`;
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
      fixings.push(hw(k, 'dowel', `dowel-${d}x${L}`, `Dowels ${d} × ${L} mm`, 'beech', { length: L, width: d, thickness: d }, p, [0, 0, 0], 'Fluted beech dowel, glued'));
      rail.features.push(featureAt(rail, 'hole', p, along(dir), { length: d, width: d, depth: L / 2 + 1 }, 'Dowel hole'));
      post.features.push(featureAt(post, 'hole', p, along(-dir), { length: d, width: d, depth: L / 2 + 1 }, 'Dowel hole'));
    });
    return { joint: { id: c.id, type: 'dowel', parts: [rail.id, post.id], dims: { diameter: d, length: L, count: n }, fixings: fixings.map((f) => f.id) }, fixings };
  }

  if (method === 'screw') {
    const { gauge: g, length: S, counterbore: cb } = throughScrewSize(T, postDepth);
    const head = jx + dir * (postDepth - cb);
    ws.forEach((w, k) => {
      fixings.push(hw(k, 'screw', `screw-${g}x${S}`, `Wood screws ${g.toFixed(1)} × ${S} mm`, 'steel', { length: S, width: g, thickness: g }, pt(head - (dir * S) / 2, w, tMid), [0, 0, 0], 'Through the post into the rail end, counterbored and plugged'));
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
  const deg = (a * 180) / Math.PI;
  const rotation: Vec3 = tAxis === 2 ? [0, dir * c.hidden * deg, 0] : [0, 0, -dir * c.hidden * deg];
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
