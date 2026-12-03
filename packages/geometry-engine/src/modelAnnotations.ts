import type { AssemblyModel, Callout, Dimension, ExplodeRange, ModelAnnotations, PartInstance, Vec3 } from '@carpenters-mate/shared-types';
import { worldBox } from './assembly';
import { APART, SUBASSEMBLIES_OUT, TOGETHER, boxDimensions, calloutOn } from './annotations';

/**
 * Measurements and labels for the designs other than the box sash (which
 * builds its own). Each works from the finished model, finding parts by id
 * and skipping anything an option leaves out (no doors, no frame…).
 */

/** Single-stage models: everything apart once the slider is a quarter of the way. */
const EXPLODED: ExplodeRange = [0.25, 1];

const r = (n: number) => Math.round(n * 10) / 10;
const f = (n: number) => `${r(n)}`;

type Ctx = {
  m: AssemblyModel;
  /** First part found among the ids (or id prefixes ending in '*'). */
  get: (...ids: string[]) => PartInstance | undefined;
  dims: Dimension[];
  callouts: Callout[];
  /** Overall width, height and depth, with the model together. */
  overall: (z?: number) => void;
  /** Some of a part's sizes (its world box), following the part. */
  sizes: (p: PartInstance | undefined, names: { width?: string; height?: string; depth?: string }, range: ExplodeRange, gap?: number) => void;
  /** A label on a part. */
  label: (p: PartInstance | undefined, label: string, detail: string | ((p: PartInstance) => string), at: Vec3, range: ExplodeRange, id?: string) => void;
  /** How two parts are joined, in words ("2 × Ø8 dowels"). */
  joinedBy: (a?: PartInstance, b?: PartInstance) => string | undefined;
};

function context(m: AssemblyModel): Ctx {
  const byId = new Map(m.parts.map((p) => [p.id, p]));
  const get = (...ids: string[]) => {
    for (const id of ids) {
      const re = new RegExp(`^${id.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
      const p = id.includes('*') ? m.parts.find((x) => re.test(x.id)) : byId.get(id);
      if (p) return p;
    }
    return undefined;
  };
  const { width: W, height: H, depth: D } = m.overall;
  const gap = Math.round(Math.max(W, H) * 0.06);
  const ctx: Ctx = {
    m, get, dims: [], callouts: [],
    overall: (z = 0) => {
      ctx.dims.push(...boxDimensions([0, 0, z], [W, H, z], { gap, range: TOGETHER, names: { width: 'overall width', height: 'overall height' } }));
      ctx.dims.push({ from: [W, 0, 0], to: [W, 0, D], offset: [gap, 0, 0], label: `${f(D)} overall depth`, range: TOGETHER });
    },
    sizes: (p, names, range, g = gap * 0.6) => {
      if (!p) return;
      const { min, max } = worldBox(p);
      const all = boxDimensions(min, max, { gap: g, names, partId: p.id, range });
      const keep = (['width', 'height', 'depth'] as const).filter((k) => names[k]);
      // boxDimensions emits width, height, depth in that order, skipping zero extents
      const order = (['width', 'height', 'depth'] as const).filter((_, i) => max[i] - min[i] >= 1);
      ctx.dims.push(...all.filter((_, i) => keep.includes(order[i])));
    },
    label: (p, label, detail, at, range, id) => {
      if (!p) return;
      ctx.callouts.push(calloutOn(p, label, { at, detail: typeof detail === 'string' ? detail : detail(p), range, id: id ?? `c-${p.id}-${ctx.callouts.length}` }));
    },
    joinedBy: (a, b) => {
      if (!a || !b) return undefined;
      const j = m.joints.find((x) => x.parts.includes(a.id) && x.parts.includes(b.id));
      if (!j) return undefined;
      const d = j.dims;
      switch (j.type) {
        case 'dowel': return d.count === 1 ? `1 × Ø${d.diameter} dowel` : `${d.count ?? ''} × Ø${d.diameter} dowels`.trim();
        case 'pocket-screw': return d.count === 1 ? '1 pocket screw' : `${d.count ?? ''} pocket screws`.trim();
        case 'mortise-tenon': return d.tenonLength ? `${d.tenonLength} mm tenons` : 'mortise and tenon';
        case 'screw': return 'screwed';
        case 'housing': return 'housed';
        default: return j.type.replace('-', ' ');
      }
    },
  };
  return ctx;
}

const size2 = (p: PartInstance) => `${f(p.size.length)} × ${f(p.size.width)}`;
const thick = (p: PartInstance) => `${f(p.size.thickness)} mm ${p.material === 'mdf' ? 'MDF' : p.material}`;
const done = (c: Ctx): ModelAnnotations => ({ dimensions: c.dims, callouts: c.callouts });

export function cabinetAnnotations(m: AssemblyModel): ModelAnnotations {
  const c = context(m);
  const side = c.get('cab-side-l'), stile = c.get('cab-stile-l'), railTop = c.get('cab-rail-top'), railBot = c.get('cab-rail-bottom');
  const door = c.get('cab-door-l', 'cab-door');
  c.overall();
  c.label(stile, 'Face frame', () => `${f(stile!.size.width)} stiles${c.joinedBy(railTop, stile) ? `, ${c.joinedBy(railTop, stile)} at each rail` : ''}`, [0.5, 0.75, 0], TOGETHER);
  c.label(railBot, 'Bottom rail', (p) => `${f(p.size.width)} deep, doubles as the kick`, [0.7, 0.5, 0], TOGETHER);
  c.label(door, 'Inset door', (p) => `${size2(p)}, ${thick(p)}`, [0.5, 0.6, 0], TOGETHER);
  // apart
  c.sizes(side, { height: 'side height', depth: 'side depth' }, EXPLODED);
  c.label(side, 'Side', (p) => `${thick(p)}${c.joinedBy(c.get('cab-bottom'), p) ? `, ${c.joinedBy(c.get('cab-bottom'), p)} each joint` : ''}`, [0.5, 0.4, 0.5], EXPLODED);
  c.sizes(c.get('cab-shelf-1'), { width: 'shelf length' }, EXPLODED);
  c.label(c.get('cab-shelf-1'), 'Adjustable shelf', (p) => `${size2(p)}, on shelf pins`, [0.7, 0.5, 0], EXPLODED);
  c.label(c.get('cab-back'), 'Back panel', (p) => `${thick(p)}, screwed to the top and bottom`, [0.6, 0.7, 1], EXPLODED);
  c.label(c.get('cab-top'), 'Top', (p) => `${size2(p)}, between the sides`, [0.6, 1, 0.5], EXPLODED);
  return done(c);
}

export function kitchenBaseAnnotations(m: AssemblyModel): ModelAnnotations {
  const c = context(m);
  const side = c.get('kb-side-l'), front = c.get('kb-door', 'kb-door-l', 'kb-drawer-1-face', 'kb-drawer-*');
  c.overall();
  const face = front?.id.includes('door') ? 'Door' : 'Drawer front';
  c.label(front, face, (p) => `${f(p.size.width)} × ${f(p.size.length)}, full overlay${face === 'Door' ? ' on 35 mm hinges' : ''}`, [0.7, 0.6, 0], TOGETHER);
  c.label(c.get('kb-plinth'), 'Plinth', (p) => `${f(p.size.width)} high, clips to the legs`, [0.3, 0.5, 0], TOGETHER);
  // apart
  c.sizes(side, { height: 'side height', depth: 'side depth' }, EXPLODED);
  c.label(side, 'Side', (p) => `${thick(p)}${c.joinedBy(c.get('kb-bottom'), p) ? `, ${c.joinedBy(c.get('kb-bottom'), p)} each joint` : ''}`, [0.5, 0.4, 0.5], EXPLODED);
  c.label(c.get('kb-rail-front'), 'Top rails', (p) => `${f(p.size.width)} wide, the worktop screws up through them`, [0.5, 1, 0.5], EXPLODED);
  c.label(c.get('kb-leg-1'), 'Legs', (p) => `${f(p.size.length)} high, ±20 mm adjustment`, [0.5, 0.3, 0], EXPLODED);
  c.label(c.get('kb-door-hinge-1'), 'Hinge cup', (p) => `Ø${f(p.size.length)} × ${f(p.size.thickness)} deep, bored in the door back`, [0.5, 0.5, 1], EXPLODED);
  c.label(c.get('kb-drawer-1-side-l', 'kb-drawer-*'), 'Drawer box', (p) => `${f(p.size.length)} long runners, ${f(p.size.width)} high sides`, [0.5, 0.5, 0.5], EXPLODED);
  c.label(c.get('kb-shelf-1'), 'Shelf', (p) => `${size2(p)}, on shelf pins`, [0.7, 0.5, 0], EXPLODED);
  return done(c);
}

export function bookcaseAnnotations(m: AssemblyModel): ModelAnnotations {
  const c = context(m);
  const side = c.get('case-side-l'), stile = c.get('face-stile-l'), rail = c.get('face-rail-top');
  c.overall();
  c.label(stile, 'Face frame', (p) => `${f(p.size.width)} stiles${c.joinedBy(rail, p) ? `, ${c.joinedBy(rail, p)} at each rail` : ''}`, [0.5, 0.7, 0], TOGETHER);
  c.label(c.get('skirt-front'), 'Skirting', (p) => `${f(p.size.width)} high, returns scribed to the wall`, [0.75, 0.5, 0], TOGETHER);
  c.label(c.get('facia-top'), 'Top facia', (p) => `${f(p.size.width)} × ${f(p.size.thickness)} moulded trim`, [0.7, 0.5, 0], TOGETHER);
  c.label(c.get('shelf-3-lip', 'shelf-1-lip'), 'Shelf lipping', (p) => `${f(p.size.width)} × ${f(p.size.thickness)}, glued and pinned`, [0.4, 0.5, 0], TOGETHER);
  // apart
  c.sizes(side, { height: 'side height', depth: 'side depth' }, EXPLODED);
  c.label(side, 'Side', (p) => `${thick(p)}${c.joinedBy(c.get('case-bottom'), p) ? `, ${c.joinedBy(c.get('case-bottom'), p)} each joint` : ''}`, [0.5, 0.35, 0.5], EXPLODED);
  c.sizes(c.get('shelf-1'), { width: 'shelf length' }, EXPLODED);
  c.label(c.get('shelf-fixed'), 'Fixed shelf', 'Dowelled in, stiffens the sides', [0.7, 0.5, 0], EXPLODED);
  c.label(c.get('platform-front'), 'Platform', (p) => `${f(p.size.width)} high frame the case sits on`, [0.6, 0.5, 0], EXPLODED);
  c.label(c.get('case-back'), 'Back panel', (p) => `${thick(p)}, screwed to the top and bottom`, [0.6, 0.6, 1], EXPLODED);
  return done(c);
}

export function panelDoorAnnotations(m: AssemblyModel): ModelAnnotations {
  const c = context(m);
  const stile = c.get('door-stile-l'), lock = c.get('door-rail-lock'), bottom = c.get('door-rail-bottom');
  c.overall();
  c.label(stile, 'Hanging stile', (p) => `${f(p.size.width)} × ${f(p.size.thickness)}, takes the hinges`, [0.5, 0.75, 0], TOGETHER);
  c.label(c.get('door-stile-r'), 'Closing stile', (p) => `${f(p.size.width)} wide, takes the lock`, [0.5, 0.3, 0], TOGETHER);
  if (lock) {
    const b = worldBox(lock);
    c.dims.push({ from: [b.max[0], 0, 0], to: [b.max[0], (b.min[1] + b.max[1]) / 2, 0], offset: [m.overall.width * 0.12, 0, 0], label: `${f((b.min[1] + b.max[1]) / 2)} to lock rail centre`, range: TOGETHER });
  }
  c.label(lock, 'Lock rail', (p) => `${f(p.size.width)} wide${c.joinedBy(p, stile) ? `, ${c.joinedBy(p, stile)}` : ''}`, [0.3, 0.5, 0], TOGETHER);
  c.label(bottom, 'Bottom rail', (p) => `${f(p.size.width)} wide`, [0.3, 0.5, 0], TOGETHER);
  c.label(c.get('door-panel-2-2', 'door-panel-1-1', 'door-panel-*'), 'Panel', (p) => `${f(p.size.width)} × ${f(p.size.length)}, free to move in its grooves`, [0.5, 0.5, 0], TOGETHER);
  // apart
  c.sizes(bottom, { width: 'rail shoulders', height: 'rail width' }, EXPLODED);
  c.sizes(stile, { height: 'stile length' }, EXPLODED);
  c.label(bottom, bottom?.features.some((x) => x.type === 'tenon') ? 'Through tenons' : 'Rail end', (p) => {
    const t = p.features.find((x) => x.type === 'tenon');
    return t ? `${f(t.dims.length)} long × ${f(t.dims.depth)} thick, wedged` : c.joinedBy(p, stile) ?? 'butt joined';
  }, [0, 0.5, 0.5], EXPLODED);
  c.label(c.get('door-muntin-1'), 'Muntin', (p) => `${f(p.size.width)} wide, stub tenoned into the rails`, [0.5, 0.4, 0], EXPLODED);
  c.label(stile, 'Panel groove', () => {
    const g = stile!.features.find((x) => x.type === 'groove');
    return g ? `${f(g.dims.width)} wide × ${f(g.dims.depth)} deep, all round` : 'Groove for the panels';
  }, [1, 0.5, 0.5], EXPLODED, 'c-groove');
  return done(c);
}

export function plantationShutterAnnotations(m: AssemblyModel): ModelAnnotations {
  const c = context(m);
  const stile = c.get('p1-stile-l'), rail = c.get('p1-rail-bot'), louvre = c.get('p1-s1-louvre-1', 'p1-*louvre*');
  const louvres = m.parts.filter((p) => /^p1-s\d+-louvre-\d+$/.test(p.id));
  c.overall();
  c.label(c.get('frame-l', 'frame-*'), 'Frame', (p) => `${f(p.size.width)} × ${f(p.size.thickness)}, fixed in the recess`, [0.5, 0.75, 0], TOGETHER);
  if (louvres.length > 1) {
    const ys = louvres.map((p) => p.position[1]).sort((a, b) => a - b);
    c.label(louvre, 'Louvres', (p) => `${louvres.length} × ${f(p.size.width)} mm blades at ${f(ys[1] - ys[0])} pitch`, [0.3, 0.5, 0], TOGETHER);
  }
  c.label(c.get('p1-s1-tilt', 'p1-*tilt*'), 'Tilt rod', 'Stapled to every louvre so they turn together', [0.5, 0.35, 0], TOGETHER);
  c.label(c.get('hinge-left-1', 'hinge-*'), 'Hinges', 'Non-mortise flag hinges', [0.5, 0.5, 0], TOGETHER);
  // panels out of the frame
  const panelStage = m.parts.some((p) => p.explode2) ? SUBASSEMBLIES_OUT : EXPLODED;
  const apart = m.parts.some((p) => p.explode2) ? APART : EXPLODED;
  c.sizes(stile, { height: 'panel height' }, panelStage);
  if (stile && rail) {
    const s = worldBox(stile), right = c.get('p1-stile-r');
    if (right) {
      const e = worldBox(right);
      c.dims.push({ from: [s.min[0], s.max[1], s.min[2]], to: [e.max[0], s.max[1], s.min[2]], offset: [0, 60, 0], label: `${f(e.max[0] - s.min[0])} panel width`, partId: rail.id, range: panelStage });
    }
  }
  c.label(stile, 'Panel stile', (p) => `${f(p.size.width)} × ${f(p.size.thickness)}, drilled for the louvre pins`, [0.5, 0.8, 0], panelStage);
  c.label(rail, 'Rail', (p) => `${f(p.size.width)} wide${c.joinedBy(p, stile) ? `, ${c.joinedBy(p, stile)}` : ''}`, [0.5, 0.5, 0], panelStage);
  // everything apart
  c.sizes(louvre, { width: 'louvre length' }, apart, 25);
  c.label(c.get('p1-s1-louvre-1-pin-l', '*pin*'), 'Louvre pins', 'Tension pins, one in each end', [0.5, 0.5, 0.5], apart);
  return done(c);
}
