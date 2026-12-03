import type { AssemblyModel, BuildStep, Dimension, Feature, PartInstance, Vec3 } from '@carpenters-mate/shared-types';
import { rotate } from './assembly';

/**
 * Setting out: where every joint and cut sits on a part, measured from its
 * ends, edges and faces, so it can be marked out with a rule and gauge.
 *
 * Works from the features the templates already put on each part (tenons,
 * mortises, dowel and screw holes, housings, grooves, rebates), so every
 * design gets it. Sides are named from the model as you look at it from the
 * front ("top end", "left edge", "back face"), which matches the 3D view.
 */

const r1 = (n: number) => Math.round(n * 10) / 10;
const fmt = (n: number) => `${r1(n)}`;

const AXIS_NAMES = [['left', 'right'], ['bottom', 'top'], ['front', 'back']] as const;

/** World name ("left", "top", "back"…) of the side a local direction points to. */
function sideName(part: PartInstance, local: Vec3): string {
  const w = rotate(local, part.rotation);
  const axis = [0, 1, 2].reduce((b, i) => (Math.abs(w[i]) > Math.abs(w[b]) ? i : b), 0);
  return AXIS_NAMES[axis][w[axis] > 0 ? 1 : 0];
}

/** A list of positions, shortened to "first at a, then every p" for a long, evenly spaced row. */
function listOf(v: number[]): string {
  if (v.length >= 5) {
    const p = r1(v[1] - v[0]);
    if (v.every((x, i) => i === 0 || Math.abs(x - v[i - 1] - p) < 0.6)) return `${v.length} at ${fmt(p)} centres, first at ${fmt(v[0])}`;
  }
  return v.map(fmt).join(', ');
}

const NAMES: Record<Feature['type'], string> = {
  tenon: 'Tenon', mortise: 'Mortise', rebate: 'Rebate', groove: 'Groove', housing: 'Housing',
  horn: 'Horn', bevel: 'Bevel', pocket: 'Pocket', hole: 'Hole',
};

/** The box a feature occupies in the part's local frame (mm, part centred on the origin). */
function featureBox(part: PartInstance, f: Feature): { x: [number, number]; y: [number, number]; z: [number, number] } {
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const { length: fl, width: fw, depth: fd } = f.dims;
  const across = f.across ?? 0;
  const x0 = -L / 2 + (f.offset ?? (L - fl) / 2);
  switch (f.face) {
    case 'edge-top':
    case 'edge-bottom': {
      const y: [number, number] = f.face === 'edge-top' ? [W / 2 - fd, W / 2] : [-W / 2, -W / 2 + fd];
      const z: [number, number] = f.type === 'rebate' ? [-T / 2, -T / 2 + fw] : [across - fw / 2, across + fw / 2];
      return { x: [x0, x0 + fl], y, z };
    }
    case 'face':
    case 'back': {
      const z: [number, number] = f.face === 'face' ? [T / 2 - fd, T / 2] : [-T / 2, -T / 2 + fd];
      return { x: [x0, x0 + fl], y: [across - fw / 2, across + fw / 2], z };
    }
    default: {
      // on an end: `across` is the position across the width; the cut is centred on the thickness
      const s = f.face === 'end-left' ? -1 : 1;
      const xs: [number, number] = s < 0 ? [-L / 2, -L / 2 + fd] : [L / 2 - fd, L / 2];
      return { x: xs, y: [across - fl / 2, across + fl / 2], z: [-fw / 2, fw / 2] };
    }
  }
}

export interface PartSettingOut {
  /** One line per feature (holes in a row are grouped). */
  lines: string[];
  /** Dimensions for the 3D view, on the part (they follow it as the model explodes), most important first. */
  dimensions: Dimension[];
}

/** How much a dimension matters when a step has room for only some: 0 the cut size, 1 where the joints go, 2 the rest. */
type Ranked = Dimension & { rank: number };

/** Setting out for one part: every feature located from the part's ends, edges and faces. */
export function partSettingOut(part: PartInstance): PartSettingOut {
  const { lines, dimensions } = ranked(part);
  return { lines, dimensions: dimensions.map(({ rank: _rank, ...d }) => d) };
}

function ranked(part: PartInstance): { lines: string[]; dimensions: Ranked[] } {
  const L = part.size.length, W = part.size.width, T = part.size.thickness;
  const endA = sideName(part, [-1, 0, 0]), endB = sideName(part, [1, 0, 0]);
  const edgeA = sideName(part, [0, -1, 0]), edgeB = sideName(part, [0, 1, 0]);
  const faceA = sideName(part, [0, 0, -1]), faceB = sideName(part, [0, 0, 1]);
  const lines: string[] = [];
  const dimensions: Ranked[] = [];

  /** World point of a local point on this part. */
  const world = (p: Vec3): Vec3 => {
    const v = rotate(p, part.rotation);
    return [part.position[0] + v[0], part.position[1] + v[1], part.position[2] + v[2]];
  };
  const localDir = (p: Vec3): Vec3 => rotate(p, part.rotation);
  /** A dimension between two local points, drawn `gap` mm out along a local direction. */
  // dimensions measured out the same side are stacked one beyond the other, like a drawing's baseline dimensions
  const levels = new Map<string, number>();
  const big = Math.max(L, W);
  const dim = (a: Vec3, b: Vec3, out: Vec3, label: string, rank = 1) => {
    const dir = [0, 1, 2].map((i) => Math.sign(Math.round(b[i] - a[i]))).join();
    const key = `${out.join()}|${dir}`;
    const level = levels.get(key) ?? 0;
    levels.set(key, level + 1);
    // spaced for the part's size, so stacked lines stay apart on screen when the whole model is in view
    const gap = Math.max(20, big * 0.04) + level * Math.max(24, big * 0.035);
    const o = localDir([out[0] * gap, out[1] * gap, out[2] * gap]);
    dimensions.push({ from: world(a), to: world(b), offset: o.map(r1) as Vec3, label, partId: part.id, rank });
  };

  // the cut size first: length along the bottom edge, width across the left end
  dim([-L / 2, -W / 2, 0], [L / 2, -W / 2, 0], [0, -1, 0], `${fmt(L)} long`, 0);
  dim([-L / 2, -W / 2, 0], [-L / 2, W / 2, 0], [-1, 0, 0], `${fmt(W)} wide`, 0);

  const along = (x0: number, x1: number) =>
    x1 - x0 >= L - 0.5 ? 'full length' : `${fmt(x0 + L / 2)} from the ${endA} end, ${fmt(L / 2 - x1)} from the ${endB} end`;

  // holes are grouped: the same size, in the same face, read as one row of centres
  const holes = new Map<string, { f: Feature; centres: Vec3[] }>();

  part.features.forEach((f) => {
    const { length: fl, width: fw, depth: fd } = f.dims;
    const b = featureBox(part, f);
    const name = NAMES[f.type];
    if (f.type === 'tenon' || f.type === 'horn') {
      const end = f.face === 'end-left' ? endA : endB;
      const s = f.face === 'end-left' ? -1 : 1;
      if (f.type === 'horn') {
        lines.push(`Horn: leave ${fmt(fl)} past the joint at the ${end} end`);
        return;
      }
      const shoulderW = (W - fw) / 2, shoulderT = (T - fd) / 2;
      lines.push(`Tenon on the ${end} end: ${fmt(fl)} long, ${fmt(fw)} wide × ${fmt(fd)} thick (shoulders ${fmt(shoulderW)} each edge, cheeks ${fmt(shoulderT)} each face)`);
      dim([s * L / 2, W / 2, 0], [s * (L / 2 + fl), W / 2, 0], [0, 1, 0], `${fmt(fl)} tenon`);
      return;
    }
    if (f.type === 'hole') {
      const key = `${f.face}|${fl}|${fw}|${fd}|${f.note ?? ''}`;
      const c: Vec3 = [(b.x[0] + b.x[1]) / 2, (b.y[0] + b.y[1]) / 2, (b.z[0] + b.z[1]) / 2];
      const g = holes.get(key) ?? { f, centres: [] };
      g.centres.push(c);
      holes.set(key, g);
      return;
    }
    if (f.type === 'bevel') {
      lines.push(`Bevel${f.angle ? ` ${f.angle}°` : ''}: ${fmt(fw)} wide, ${fmt(fd)} down at the edge`);
      return;
    }
    if (f.type === 'pocket') {
      lines.push(`Pocket: ${fmt(fl)} × ${fmt(fw)}, ${along(b.x[0], b.x[1])}`);
      return;
    }
    // mortises, housings, grooves and rebates in an edge or face
    // a housing 0 deep is a seat to mark, not a cut
    const deep = fd > 0 ? ` × ${fmt(fd)} deep` : ' (marked seat, no depth)';
    const size = `${fmt(fl)} long × ${fmt(fw)} wide${deep}`;
    const full = fl >= L - 0.5;
    let where = '';
    let out: Vec3 = [0, 0, 0];
    let lineY = 0, lineZ = 0;
    if (f.face === 'edge-top' || f.face === 'edge-bottom') {
      const edge = f.face === 'edge-top' ? edgeB : edgeA;
      const fromA = b.z[0] + T / 2, fromB = T / 2 - b.z[1];
      const set = f.type === 'rebate' ? `on the ${faceA} face side` : fromA < 0.5 ? `on the ${faceA} face side` : fromB < 0.5 ? `on the ${faceB} face side` : `${fmt(fromA)} in from the ${faceA} face, ${fmt(fromB)} from the ${faceB} face`;
      where = `in the ${edge} edge, ${set}`;
      out = [0, f.face === 'edge-top' ? 1 : -1, 0];
      lineY = f.face === 'edge-top' ? W / 2 : -W / 2;
      lineZ = (b.z[0] + b.z[1]) / 2;
    } else if (f.face === 'face' || f.face === 'back') {
      const face = f.face === 'face' ? faceB : faceA;
      const fromA = b.y[0] + W / 2, fromB = W / 2 - b.y[1];
      const set = fromA < 0.5 ? `along the ${edgeA} edge` : fromB < 0.5 ? `along the ${edgeB} edge` : `${fmt(fromA)} from the ${edgeA} edge, ${fmt(fromB)} from the ${edgeB} edge`;
      where = `in the ${face} face, ${set}`;
      out = [0, 0, f.face === 'face' ? 1 : -1];
      lineY = (b.y[0] + b.y[1]) / 2;
      lineZ = f.face === 'face' ? T / 2 : -T / 2;
    } else {
      const end = f.face === 'end-left' ? endA : endB;
      lines.push(`${name} in the ${end} end: ${size}, ${fmt(b.y[0] + W / 2)} from the ${edgeA} edge`);
      return;
    }
    lines.push(`${name} ${where}: ${full ? `${fmt(fw)} wide${deep}, full length` : `${size}, ${along(b.x[0], b.x[1])}`}`);
    if (!full) {
      const start = b.x[0] + L / 2;
      // from the nearer end, as you would mark it
      const fromEnd = L / 2 - b.x[1];
      if (start <= fromEnd) {
        if (start > 0.5) dim([-L / 2, lineY, lineZ], [b.x[0], lineY, lineZ], out, `${fmt(start)} to ${name.toLowerCase()}`);
      } else if (fromEnd > 0.5) dim([L / 2, lineY, lineZ], [b.x[1], lineY, lineZ], out, `${fmt(fromEnd)} to ${name.toLowerCase()}`);
      dim([b.x[0], lineY, lineZ], [b.x[1], lineY, lineZ], out, `${fmt(fl)} ${name.toLowerCase()}`);
    }
  });

  for (const { f, centres } of holes.values()) {
    const { length: d, depth } = f.dims;
    const what = f.note ?? 'Hole';
    const n = centres.length;
    const head = `${n > 1 ? `${n} × ` : ''}${what} Ø${fmt(d)}, ${fmt(depth)} deep`;
    if (f.face === 'end-left' || f.face === 'end-right') {
      const s = f.face === 'end-left' ? -1 : 1;
      const end = s < 0 ? endA : endB;
      const ys = [...new Set(centres.map((c) => r1(c[1] + W / 2)))].sort((a, b) => a - b);
      lines.push(`${head} in the ${end} end, centred on the thickness, at ${ys.map(fmt).join(', ')} from the ${edgeA} edge`);
      ys.forEach((y, i) => dim([s * L / 2, -W / 2, 0], [s * L / 2, y - W / 2, 0], [s, 0, 0], i === 0 ? `${fmt(y)} to ${what.toLowerCase()}` : fmt(y), i === 0 ? 1 : 2));
      continue;
    }
    const uniq = (v: number[]) => [...new Set(v.map(r1))].sort((a, b) => a - b);
    const xs = uniq(centres.map((c) => c[0] + L / 2));
    const onEdge = f.face === 'edge-top' || f.face === 'edge-bottom';
    const side = onEdge ? (f.face === 'edge-top' ? edgeB : edgeA) : f.face === 'face' ? faceB : faceA;
    const across = uniq(centres.map((c) => (onEdge ? c[2] + T / 2 : c[1] + W / 2)));
    const span = onEdge ? T : W;
    // measure across from the nearer side when every hole is on one side of the middle
    const flip = across.every((a) => a > span / 2 + 0.5);
    const acrossRef = onEdge ? `${flip ? faceB : faceA} face` : `${flip ? edgeB : edgeA} edge`;
    const acrossOf = (c: Vec3) => r1(flip ? span - (onEdge ? c[2] + T / 2 : c[1] + W / 2) : onEdge ? c[2] + T / 2 : c[1] + W / 2);
    const flipX = xs.length === 1 && xs[0] > L / 2;
    const alongText = flipX ? `${fmt(L - xs[0])} from the ${endB} end` : `${listOf(xs)} from the ${endA} end`;
    // rows (one position along the part): the same holes across in each row, or listed row by row
    const rows = xs.map((x) => uniq(centres.filter((c) => r1(c[0] + L / 2) === x).map(acrossOf)));
    const same = rows.every((r) => r.join() === rows[0].join());
    const acrossText = same
      ? `${xs.length > 1 && rows[0].length > 1 ? 'at each, ' : ''}${listOf(rows[0])} from the ${acrossRef}`
      : `from the ${acrossRef}: ${xs.map((x, i) => `row at ${fmt(x)}: ${rows[i].map(fmt).join(", ")}`).join("; ")}`;
    lines.push(`${head} in the ${side} ${onEdge ? 'edge' : 'face'}: ${alongText}; ${acrossText}`);
    const lineY = onEdge ? (f.face === 'edge-top' ? W / 2 : -W / 2) : across[0] - W / 2;
    const lineZ = onEdge ? across[0] - T / 2 : f.face === 'face' ? T / 2 : -T / 2;
    const out: Vec3 = onEdge ? [0, f.face === 'edge-top' ? 1 : -1, 0] : [0, 0, f.face === 'face' ? 1 : -1];
    // the first hole from the end, then the spacing to the next; the rest only if there is room
    const label = what.toLowerCase();
    const pitch = xs.length > 1 ? xs[1] - xs[0] : 0;
    const even = xs.length > 2 && xs.every((v, j) => j === 0 || Math.abs(v - xs[j - 1] - pitch) < 0.6);
    xs.forEach((x, i) => {
      // an even row reads from the first hole and the centres; the rest add only clutter
      if (even && i > 1) return;
      if (i === 1) {
        const p = x - xs[0];
        dim([xs[0] - L / 2, lineY, lineZ], [x - L / 2, lineY, lineZ], out, even ? `${fmt(p)} centres` : fmt(p), 1);
        return;
      }
      dim([-L / 2, lineY, lineZ], [x - L / 2, lineY, lineZ], out, i === 0 ? `${fmt(x)} to ${label}` : fmt(x), i === 0 ? 1 : 2);
    });
    if (!onEdge) {
      const x = xs[0] - L / 2;
      across.forEach((y, i) => { if (y > 0.5) dim([x, -W / 2, lineZ], [x, y - W / 2, lineZ], out, i === 0 ? `${fmt(y)} in` : fmt(y), i === 0 ? 1 : 2); });
    }
  }
  dimensions.sort((a, b) => a.rank - b.rank);
  return { lines, dimensions };
}

export interface StepSettingOut {
  /** Per kind of part in the step (first of each cut-list line), what to mark out. */
  parts: { partId: string; name: string; qty: number; lines: string[]; mirrored: boolean }[];
  dimensions: Dimension[];
}

/** Most setting-out dimensions drawn in the 3D view for one step, so it stays readable: the cut sizes and joint positions come first. */
const MAX_STEP_DIMS = 18;

/**
 * Setting out for a build step: the joints and cuts on the parts it adds (or,
 * for a step that only joins parts, the parts its joints connect). Identical
 * parts are listed once with their count; hardware (dowels, screws) is left out.
 */
export function stepSettingOut(model: AssemblyModel, step: BuildStep): StepSettingOut {
  let ids = step.adds;
  if (!ids.length) ids = step.joints.flatMap((jid) => model.joints.find((j) => j.id === jid)?.parts ?? []);
  const inStep = model.parts.filter((p) => ids.includes(p.id) && p.category !== 'hardware' && p.category !== 'glass' && p.features.length > 0);
  const bySpec = new Map<string, PartInstance[]>();
  for (const p of inStep) bySpec.set(p.partSpecId, [...(bySpec.get(p.partSpecId) ?? []), p]);
  const parts: StepSettingOut['parts'] = [];
  const dimensions: Ranked[] = [];
  for (const group of bySpec.values()) {
    const first = group[0];
    const s = ranked(first);
    if (!s.lines.length) continue;
    const shape = (p: PartInstance) => p.features.map((f) => `${f.type}:${f.face}`).sort().join(',');
    const mirrored = group.some((p) => shape(p) !== shape(first));
    parts.push({ partId: first.id, name: first.specName ?? first.name, qty: group.length, lines: s.lines, mirrored });
    // leave out a cut length the step already draws (e.g. "581 sash height")
    const drawn = step.dimensions.map((d) => Math.hypot(...d.to.map((v, i) => v - d.from[i])));
    const already = (d: Dimension) =>
      (d.label.endsWith(' long') && drawn.some((len) => Math.abs(len - first.size.length) < 1.5)) ||
      (d.label.endsWith(' wide') && drawn.some((len) => Math.abs(len - first.size.width) < 1.5));
    dimensions.push(...s.dimensions.filter((d) => !already(d)));
  }
  // every part's cut size and joint positions before any part's extras (the sort keeps part order within a rank)
  dimensions.sort((a, b) => a.rank - b.rank);
  return { parts, dimensions: dimensions.slice(0, MAX_STEP_DIMS).map(({ rank: _rank, ...d }) => d) };
}
