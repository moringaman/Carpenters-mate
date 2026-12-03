import { Template } from '../Template';
import { plantationShutterAnnotations } from '../modelAnnotations';
import { cutListFromModel, placePart, Orientation } from '../assembly';
import {
  AssemblyModel,
  BuildResult,
  BuildStep,
  Feature,
  Joint,
  PartCategory,
  PartInstance,
  TemplateInput,
  Vec3,
  woodSpeciesOptions,
} from '@carpenters-mate/shared-types';
import { InputError, pickAdvanced, resolveInputs } from '../inputs';
import { beforeYouStart, CHECK, finishSteps, frameJoinGuide, guide, SAFETY } from '../guidance';
import { joinCorner, joinSelect, joinWording, pickJoin } from '../joinery';
import type { JoinMethod } from '@carpenters-mate/shared-types';

const PANEL_JOINS: JoinMethod[] = ['mortise-tenon', 'dowel', 'pocket-screw', 'screw'];

export type ShutterLayout = 'single' | 'double' | 'bi-fold';
export type ShutterFrame = 'L-frame' | 'Z-frame' | 'none';
export type ShutterTilt = 'front' | 'hidden';

/** Standard louvre blade widths (mm) and their blade thickness. */
export const LOUVRE_SIZES: Record<string, number> = { '63': 10, '76': 11, '89': 11, '114': 13 };

const PANELS: Record<ShutterLayout, number> = { single: 1, double: 2, 'bi-fold': 4 };

/**
 * Plantation shutters fitted inside a window recess.
 *
 * Layout (x right, y up, z front to back; origin bottom-left of the recess at
 * the front of the open louvres). All panels sit on one centre plane; open
 * louvres stand straight out from it, which sets the overall depth.
 *
 *  - Frame (optional) lines the recess: two sides and a head/sill rail.
 *  - Panels: two stiles, top and bottom rails and an optional mid rail,
 *    joined at the corners by the chosen method (mortise and tenon, dowels,
 *    pocket screws or plugged screws). Louvres pivot on pins in holes
 *    drilled in the stiles and are linked by a tilt rod.
 *  - single = 1 panel hinged left; double = 2 panels meeting in the middle;
 *    bi-fold = 4 panels, each side a hinged pair.
 *
 * Louvre count per section: as many as fit with the blades fully closed
 * (pitch = louvre width - overlap), the stack centred between the rails.
 */
export class PlantationShutter implements Template {
  readonly id = 'plantation-shutter';
  readonly name = 'Plantation Shutters';
  readonly description = 'Louvred shutters for a window recess: single, double or bi-fold';
  readonly inputs: TemplateInput[] = [
    { key: 'W', label: 'Recess Width', unit: 'mm', default: 1200, min: 300, max: 4000 },
    { key: 'H', label: 'Recess Height', unit: 'mm', default: 1500, min: 400, max: 3000 },
    { key: 'frameDepth', label: 'Frame Depth', unit: 'mm', default: 60, min: 20, max: 150 },
    { key: 'stileWidth', label: 'Stile Width', unit: 'mm', default: 50, min: 30, max: 100 },
    { key: 'railWidth', label: 'Rail Width', unit: 'mm', default: 75, min: 40, max: 200 },
    { key: 'panelThickness', label: 'Panel Thickness', unit: 'mm', default: 27, min: 18, max: 45 },
    { key: 'midRailHeight', label: 'Mid Rail Height (0 = none)', unit: 'mm', default: 0, min: 0, max: 3000 },
    // ── Advanced ──
    { key: 'louvreOverlap', label: 'Louvre Overlap', unit: 'mm', default: 11, min: 5, max: 25, advanced: true, hint: 'How much each closed louvre covers the next' },
    { key: 'louvreThickness', label: 'Louvre Thickness', unit: 'mm', default: 0, min: 0, max: 20, advanced: true, hint: '0 = standard for the louvre width' },
    { key: 'hingeGap', label: 'Hinge Gap', unit: 'mm', default: 3, min: 1, max: 8, advanced: true, hint: 'Hinge sides and bi-fold folds' },
    { key: 'meetingGap', label: 'Meeting Gap', unit: 'mm', default: 3, min: 1, max: 8, advanced: true, hint: 'Where two panels meet' },
    { key: 'topBottomGap', label: 'Top / Bottom Gap', unit: 'mm', default: 3, min: 1, max: 10, advanced: true },
    { key: 'tenonLength', label: 'Tenon Length', unit: 'mm', default: 35, min: 15, max: 80, advanced: true, hint: 'Mortise & tenon only; no longer than the stile width' },
  ];
  readonly selects = [
    { key: 'layout', label: 'Layout', options: [
      { value: 'single', label: 'Single' }, { value: 'double', label: 'Double' }, { value: 'bi-fold', label: 'Bi-fold' },
    ], default: 'double' },
    { key: 'louvre', label: 'Louvre Width', options: Object.keys(LOUVRE_SIZES).map((v) => ({ value: v, label: `${v} mm` })), default: '89' },
    { key: 'frame', label: 'Frame', options: [
      { value: 'L-frame', label: 'L-frame' }, { value: 'Z-frame', label: 'Z-frame' }, { value: 'none', label: 'No frame' },
    ], default: 'L-frame' },
    { key: 'tilt', label: 'Tilt', options: [
      { value: 'front', label: 'Front tilt rod' }, { value: 'hidden', label: 'Hidden tilt' },
    ], default: 'front' },
    joinSelect('joints', 'Panel Joints', PANEL_JOINS, 'mortise-tenon'),
    { key: 'species', label: 'Timber Species', options: woodSpeciesOptions.map(({ value, label }) => ({ value, label })), default: 'pine' },
  ];
  readonly defaults = {
    /** Gap at each hinge side and between hinged bi-fold panels. */
    hingeGap: 3,
    /** Gap where panels meet. */
    meetingGap: 3,
    /** Gap above and below the panels. */
    topBottomGap: 3,
    /** How much each closed louvre overlaps the next. */
    louvreOverlap: 11,
    /** Clearance between a louvre end and the stile. */
    pinClearance: 1.5,
    pinDiameter: 3,
    pinLength: 20,
    /** How far each pin is pushed into the stile. */
    pinIntoStile: 10,
    tenonLength: 35,
    /** 0 = the standard thickness for the louvre width (LOUVRE_SIZES). */
    louvreThickness: 0,
    lFrameThickness: 20,
    zFrameThickness: 25,
    /** Longest louvre that will not sag. */
    maxLouvreLength: 760,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const model = this.model(inputs, selects);
    return { templateId: this.id, inputs, selects, defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) }, cutList: cutListFromModel(model) };
  }

  model(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const m = this.buildModel(inputs, selects);
    return { ...m, annotations: plantationShutterAnnotations(m) };
  }

  private buildModel(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const v = resolveInputs(this.inputs, inputs);
    const { W, H, frameDepth: fd, stileWidth: sw, railWidth: rw, panelThickness: pt, midRailHeight: mid } = v;
    const layout = (selects?.layout as ShutterLayout) in PANELS ? (selects.layout as ShutterLayout) : 'double';
    const frame: ShutterFrame = ['L-frame', 'Z-frame', 'none'].includes(selects?.frame) ? (selects.frame as ShutterFrame) : 'L-frame';
    const tilt: ShutterTilt = selects?.tilt === 'hidden' ? 'hidden' : 'front';
    const lwKey = selects?.louvre && LOUVRE_SIZES[selects.louvre] ? selects.louvre : '89';
    const lw = Number(lwKey);
    const d = { ...this.defaults, ...v };
    const bt = d.louvreThickness > 0 ? d.louvreThickness : LOUVRE_SIZES[lwKey];
    const species = woodSpeciesOptions.some((s) => s.value === selects?.species) ? selects.species : 'pine';
    if (d.louvreThickness > 0 && d.louvreThickness < 6) throw new InputError('louvreThickness', `Louvre thickness must be 0 (standard) or at least 6 mm (got ${d.louvreThickness})`);
    if (bt >= pt) throw new InputError('louvreThickness', `Louvres (${bt} mm) must be thinner than the panel (${pt} mm)`);
    if (d.louvreOverlap >= lw / 2) throw new InputError('louvreOverlap', `Louvre overlap (${d.louvreOverlap} mm) must be less than half the ${lw} mm louvre width`);
    const join = pickJoin(selects?.joints, PANEL_JOINS, 'mortise-tenon');
    const mt = join === 'mortise-tenon';
    if (mt && d.tenonLength > sw) throw new InputError('tenonLength', `Tenon length (${d.tenonLength} mm) can't be longer than the stile width (${sw} mm)`);
    const g = d.hingeGap, mg = d.meetingGap, tg = d.topBottomGap, pc = d.pinClearance;
    const np = PANELS[layout];
    const pitch = lw - d.louvreOverlap;
    const tl = d.tenonLength;

    // ── Layout ─────────────────────────────────────────────────────────────
    const ft = frame === 'none' ? 0 : frame === 'L-frame' ? d.lFrameThickness : d.zFrameThickness;
    const depth = Math.max(lw + 16, fd);
    const zc = depth / 2; // panel centre plane
    const ox0 = ft, oy0 = ft, ow = W - 2 * ft, oh = H - 2 * ft;
    // gaps across the opening: hinge sides and bi-fold folds use g, the meeting line uses mg
    const gaps = layout === 'single' ? 2 * g : layout === 'double' ? 2 * g + mg : 4 * g + mg;
    const pw = (ow - gaps) / np;
    const ph = oh - 2 * tg;
    const py = oy0 + tg;
    if (pw < 2 * sw + 60) throw new InputError('W', `Recess width ${W} mm is too narrow for a ${layout} layout with ${sw} mm stiles (needs at least ${Math.ceil(W + np * (2 * sw + 60 - pw))} mm)`);
    if (ph < 2 * rw + 2 * lw) throw new InputError('H', `Recess height ${H} mm is too low for ${rw} mm rails and ${lw} mm louvres (needs at least ${Math.ceil(H + 2 * rw + 2 * lw - ph)} mm)`);
    const gapAfter = (i: number) => (layout === 'double' && i === 0) || (layout === 'bi-fold' && i === 1) ? mg : g;
    const panelX: number[] = [];
    for (let i = 0, x = ox0 + g; i < np; i++) { panelX.push(x); x += pw + gapAfter(i); }

    // sections between rails
    let midY: number | null = null;
    if (mid > 0) {
      const lo = py + rw + lw + rw / 2, hi = py + ph - rw - lw - rw / 2;
      if (mid < lo || mid > hi) throw new InputError('midRailHeight', `midRailHeight must be between ${Math.ceil(lo)} and ${Math.floor(hi)}`);
      midY = mid;
    }
    const sections: [number, number][] = midY === null
      ? [[py + rw, py + ph - rw]]
      : [[py + rw, midY - rw / 2], [midY + rw / 2, py + ph - rw]];
    const louvreYs = sections.map(([y0, y1]) => {
      const h = y1 - y0;
      const n = Math.max(1, Math.floor((h - lw) / pitch) + 1);
      const first = y0 + (h - (n - 1) * pitch) / 2;
      return Array.from({ length: n }, (_, k) => first + k * pitch);
    });
    const louvreLen = pw - 2 * sw - 2 * pc;
    const E = Math.max(W, H) * 0.3;

    const parts: PartInstance[] = [];
    type P = {
      id: string; partSpecId: string; name: string; specName?: string; category: PartCategory; material: string;
      length: number; width: number; thickness: number; group: string; explode: Vec3; explode2?: Vec3;
      features?: Feature[]; notes?: string; tilt?: boolean;
    };
    const add = (p: P, min: Vec3, o: Orientation) => {
      const { length, width, thickness, features = [], ...rest } = p;
      parts.push(placePart({ ...rest, size: { length, width, thickness }, features }, min, o));
    };
    const timber = { category: 'solid' as const, material: species };
    const joints: Joint[] = [];
    const j = (id: string, type: Joint['type'], a: string, b: string, dims: Record<string, number> = {}) => {
      joints.push({ id, type, parts: [a, b], dims });
      return id;
    };

    // ── Frame ──────────────────────────────────────────────────────────────
    const frameIds: string[] = [];
    const frameJ: string[] = [];
    if (frame !== 'none') {
      const fz = zc - fd / 2;
      const fr = { ...timber, group: 'frame', explode2: [0, 0, 0] as Vec3 };
      const note = frame === 'L-frame' ? 'L-frame: face flange covers the recess edge' : 'Z-frame: stepped profile sits proud of the recess';
      add({ ...fr, id: 'frame-l', partSpecId: 'frame-side', specName: 'Frame sides', name: 'Left frame side', length: H, width: fd, thickness: ft, explode: [-E * 0.35, 0, 0], notes: note }, [0, 0, fz], 'YZX');
      add({ ...fr, id: 'frame-r', partSpecId: 'frame-side', specName: 'Frame sides', name: 'Right frame side', length: H, width: fd, thickness: ft, explode: [E * 0.35, 0, 0], notes: note }, [W - ft, 0, fz], 'YZX');
      add({ ...fr, id: 'frame-top', partSpecId: 'frame-rail', specName: 'Frame head and sill', name: 'Frame head', length: W - 2 * ft, width: fd, thickness: ft, explode: [0, E * 0.35, 0] }, [ft, H - ft, fz], 'XZY');
      add({ ...fr, id: 'frame-bot', partSpecId: 'frame-rail', specName: 'Frame head and sill', name: 'Frame sill', length: W - 2 * ft, width: fd, thickness: ft, explode: [0, -E * 0.35, 0] }, [ft, 0, fz], 'XZY');
      frameIds.push('frame-l', 'frame-r', 'frame-top', 'frame-bot');
      for (const [a, b] of [['frame-top', 'frame-l'], ['frame-top', 'frame-r'], ['frame-bot', 'frame-l'], ['frame-bot', 'frame-r']]) {
        frameJ.push(j(`j-${a}-${b}`, 'screw', a, b, { count: 2, length: 50 }));
      }
    }

    // ── Panels ─────────────────────────────────────────────────────────────
    const stileIds: string[] = [], railIds: string[] = [], louvreIds: string[] = [], pinIds: string[] = [], rodIds: string[] = [];
    const cornerJ: string[] = [], fixingIds: string[] = [], pinLouvreJ: string[] = [], pinStileJ: string[] = [], rodJ: string[] = [];
    const tenonW = Math.round(rw * 0.75), tenonT = Math.round(pt / 3);
    for (let i = 0; i < np; i++) {
      const px = panelX[i];
      const pre = `p${i + 1}`;
      const label = np === 1 ? 'Panel' : `Panel ${i + 1}`;
      const s1: Vec3 = [(i - (np - 1) / 2) * E * 0.25, 0, -E * 1.1];
      const xiL = px + sw, xiR = px + pw - sw; // inner faces of the stiles

      // rails (tenoned, dowelled or screwed into the stiles)
      const rails: { id: string; spec: string; name: string; y: number; e2: Vec3 }[] = [
        { id: `${pre}-rail-bot`, spec: 'rail-bottom', name: `${label} bottom rail`, y: py, e2: [0, -E * 0.3, 0] },
        { id: `${pre}-rail-top`, spec: 'rail-top', name: `${label} top rail`, y: py + ph - rw, e2: [0, E * 0.3, 0] },
        ...(midY !== null ? [{ id: `${pre}-rail-mid`, spec: 'rail-mid', name: `${label} mid rail`, y: midY - rw / 2, e2: [0, 0, 0] as Vec3 }] : []),
      ];

      // stiles: mortises for each rail and a pin hole for every louvre
      const stileFeatures = (inner: Feature['face']): Feature[] => [
        ...louvreYs.flat().map((yc): Feature => ({ type: 'hole', face: inner, dims: { length: d.pinDiameter, width: d.pinDiameter, depth: d.pinIntoStile + 2 }, offset: yc - py - d.pinDiameter / 2, note: 'Louvre pin hole' })),
      ];
      const stile = { ...timber, partSpecId: 'stile', specName: 'Panel stiles', length: ph, width: sw, thickness: pt, group: `panel-${i + 1}`, explode: s1 };
      add({ ...stile, id: `${pre}-stile-l`, name: `${label} left stile`, explode2: [-E * 0.35, 0, 0], features: stileFeatures('edge-bottom') }, [px, py, zc - pt / 2], 'YXZ');
      add({ ...stile, id: `${pre}-stile-r`, name: `${label} right stile`, explode2: [E * 0.35, 0, 0], features: stileFeatures('edge-top') }, [px + pw - sw, py, zc - pt / 2], 'YXZ');
      stileIds.push(`${pre}-stile-l`, `${pre}-stile-r`);

      for (const r of rails) {
        add({
          ...timber, id: r.id, partSpecId: r.spec, specName: r.spec === 'rail-mid' ? 'Mid rails' : r.spec === 'rail-top' ? 'Top rails' : 'Bottom rails',
          name: r.name, length: pw - 2 * sw, width: rw, thickness: pt, group: `panel-${i + 1}`, explode: s1, explode2: r.e2,
        }, [px + sw, r.y, zc - pt / 2], 'XYZ');
        railIds.push(r.id);
        const byId = (id: string) => parts.find((p) => p.id === id)!;
        for (const side of ['l', 'r'] as const) {
          // pocket holes go in the back (window side) face
          const { joint, fixings } = joinCorner(join, { id: `j-${r.id}-${side}`, rail: byId(r.id), post: byId(`${pre}-stile-${side}`), end: side === 'l' ? 'left' : 'right', hidden: 1 }, { length: tl, width: tenonW, thickness: tenonT });
          joints.push(joint);
          parts.push(...fixings);
          cornerJ.push(joint.id);
          fixingIds.push(...fixings.map((f) => f.id));
        }
      }

      // louvres, pins and tilt rods, per section
      louvreYs.forEach((ys, si) => {
        const sec = louvreYs.length > 1 ? (si === 0 ? ' (lower)' : ' (upper)') : '';
        ys.forEach((yc, k) => {
          const lid = `${pre}-s${si + 1}-louvre-${k + 1}`;
          add({
            ...timber, id: lid, partSpecId: 'louvre', specName: `Louvres ${lw} mm`, name: `${label} louvre ${k + 1}${sec}`,
            length: louvreLen, width: lw, thickness: bt, group: `panel-${i + 1}`, explode: s1, explode2: [0, 0, -E * 0.12], tilt: true,
            features: [
              { type: 'hole', face: 'end-left', dims: { length: d.pinDiameter, width: d.pinDiameter, depth: d.pinLength - d.pinIntoStile }, note: 'Pin hole' },
              { type: 'hole', face: 'end-right', dims: { length: d.pinDiameter, width: d.pinDiameter, depth: d.pinLength - d.pinIntoStile }, note: 'Pin hole' },
            ],
            notes: louvreLen > d.maxLouvreLength ? `Longer than ${d.maxLouvreLength} mm: may sag, consider more panels` : 'Elliptical blade',
          }, [xiL + pc, yc - bt / 2, zc - lw / 2], 'XZY');
          louvreIds.push(lid);
          for (const side of ['l', 'r'] as const) {
            const pid = `${lid}-pin-${side}`;
            const x0 = side === 'l' ? xiL - d.pinIntoStile : xiR + d.pinIntoStile - d.pinLength;
            add({
              id: pid, partSpecId: 'louvre-pin', specName: 'Louvre pins', name: `${label} louvre ${k + 1}${sec} ${side === 'l' ? 'left' : 'right'} pin`,
              category: 'hardware', material: 'steel', length: d.pinLength, width: d.pinDiameter, thickness: d.pinDiameter,
              group: 'louvre-pins', explode: s1, explode2: [(side === 'l' ? -1 : 1) * E * 0.18, 0, -E * 0.06],
              notes: 'Tension pin',
            }, [x0, yc - d.pinDiameter / 2, zc - d.pinDiameter / 2], 'XYZ');
            pinIds.push(pid);
            pinLouvreJ.push(j(`j-${pid}-louvre`, 'louvre-pin', pid, lid, { diameter: d.pinDiameter }));
            pinStileJ.push(j(`j-${pid}-stile`, 'louvre-pin', pid, `${pre}-stile-${side}`, { diameter: d.pinDiameter }));
          }
        });
        // tilt rod: front rod stapled to the louvre fronts, or a hidden bar behind them by the right stile
        const span = (ys.length - 1) * pitch + 20;
        const rid = `${pre}-s${si + 1}-tilt`;
        if (tilt === 'front') {
          add({
            ...timber, id: rid, partSpecId: louvreYs.length > 1 ? `tilt-rod-${si + 1}` : 'tilt-rod', specName: `Tilt rods${sec}`,
            name: `${label} tilt rod${sec}`, length: span, width: 12, thickness: 6, group: `panel-${i + 1}`, explode: s1, explode2: [0, 0, -E * 0.3],
            notes: 'Stapled to the front edge of every louvre',
          }, [px + pw / 2 - 6, ys[0] - 10, zc - lw / 2 - 7], 'YXZ');
        } else {
          add({
            id: rid, partSpecId: louvreYs.length > 1 ? `tilt-bar-${si + 1}` : 'tilt-bar', specName: `Hidden tilt bars${sec}`,
            name: `${label} hidden tilt bar${sec}`, category: 'hardware', material: 'steel', length: span, width: 10, thickness: 4,
            group: `panel-${i + 1}`, explode: s1, explode2: [0, 0, E * 0.3], notes: 'Linked to each louvre at the back, beside the stile',
          }, [xiR - 40, ys[0] - 10, zc + lw / 2 + 1], 'YXZ');
        }
        rodIds.push(rid);
        rodJ.push(j(`j-${rid}`, 'staple', rid, `${pre}-s${si + 1}-louvre-1`, { count: ys.length }));
      });
    }

    // ── Hinges ─────────────────────────────────────────────────────────────
    const hingeIds: string[] = [];
    const hingeJ: string[] = [];
    const hingeYs = ph > 1200 ? [py + 100, py + ph / 2 - 30, py + ph - 160] : [py + 100, py + ph - 160];
    // [gap x, stile on one side, partner on the other side (frame, stile or none)]
    const lines: [number, string, string | null, string][] = [];
    const leftPartner = frame === 'none' ? null : 'frame-l';
    const rightPartner = frame === 'none' ? null : 'frame-r';
    lines.push([panelX[0] - g, 'p1-stile-l', leftPartner, 'left']);
    if (layout === 'double') lines.push([panelX[1] + pw, 'p2-stile-r', rightPartner, 'right']);
    if (layout === 'bi-fold') {
      lines.push([panelX[0] + pw, 'p1-stile-r', 'p2-stile-l', 'fold-left']);
      lines.push([panelX[2] + pw, 'p3-stile-r', 'p4-stile-l', 'fold-right']);
      lines.push([panelX[3] + pw, 'p4-stile-r', rightPartner, 'right']);
    }
    for (const [x, stileId, partner, tag] of lines) {
      hingeYs.forEach((y, k) => {
        const hid = `hinge-${tag}-${k + 1}`;
        const panelNo = Number(stileId[1]);
        add({
          id: hid, partSpecId: 'hinge', specName: 'Hinges', name: `Hinge, ${tag.replace('-', ' ')} ${k + 1}`,
          category: 'hardware', material: 'brass', length: 60, width: g, thickness: 20, group: 'hinges',
          explode: [(panelNo - 1 - (np - 1) / 2) * E * 0.25, 0, -E * 0.55], notes: 'Non-mortise flag hinge',
        }, [x, y, zc - 10], 'YXZ');
        hingeIds.push(hid);
        hingeJ.push(j(`j-${hid}-panel`, 'screw', hid, stileId, { count: 3, length: 20 }));
        if (partner) hingeJ.push(j(`j-${hid}-partner`, 'screw', hid, partner, { count: 3, length: 20 }));
      });
    }

    // ── Build steps ────────────────────────────────────────────────────────
    const pinFocus: Vec3 = [panelX[0] + sw, louvreYs[0][0], zc];
    const nLouvres = louvreIds.length / np;
    const words = joinWording(join, { tenonLength: tl, T: pt, postDepth: sw, railWidth: rw });
    const fg = frameJoinGuide(join, { T: pt, postDepth: sw, railWidth: rw, tenonLength: tl, tenonThickness: tenonT, frame: 'panel' });
    const panels = np === 1 ? 'the panel' : `all ${np} panels`;
    const steps: Omit<BuildStep, 'n'>[] = [
      {
        title: 'Cut the stiles', adds: stileIds, joints: [],
        dimensions: [{ from: [panelX[0], py, 0], to: [panelX[0], py + ph, 0], label: `${ph} panel height` }],
        tools: ['Table saw', 'Planer', 'Square'],
        tip: `Mark all ${stileIds.length} stiles together so the pin holes line up across the panels.`,
        camera: 'iso',
        guide: guide(
          `The stiles are the uprights of each shutter panel. They hold the louvres, so all ${stileIds.length} must be identical or the louvres will not line up from panel to panel.`,
          {
            markingOut: [
              `Plane all ${stileIds.length} stiles straight to ${sw} × ${pt} mm and cut them to ${ph} mm long. That is the recess height${ft ? ` less the ${ft} mm frame top and bottom` : ''} and a ${tg} mm gap above and below.`,
              'Mark the face side and face edge of each one. The face edges face the louvres.',
              `Clamp them all together, face edges up and ends level, and square the rail positions (${rw} mm wide at each end${railIds.length > 2 * np ? ', plus the mid rail' : ''}) across all of them at once.`,
            ],
            how: ['Number the stiles in pairs (1L, 1R, 2L, 2R...) so each pair stays together.'],
            checks: ['Stand the stiles side by side: they should be exactly the same length, and every line should line up.'],
            safety: [SAFETY.tableSaw],
            mistakes: ['Cutting each stile to length separately with a tape: small differences show as louvres out of line between panels.'],
          },
        ),
      },
      {
        title: 'Drill the louvre pin holes', adds: [], joints: [],
        dimensions: [{ from: [panelX[0] + sw, louvreYs[0][0], zc], to: [panelX[0] + sw, louvreYs[0][0] + pitch, zc], label: `${pitch} louvre pitch` }],
        tools: ['Louvre drilling jig', `${d.pinDiameter} mm brad-point bit`, 'Depth stop'],
        tip: `Holes on the centre line of each stile, ${pitch} mm apart (louvre ${lw} minus ${d.louvreOverlap} overlap), ${d.pinIntoStile + 2} mm deep.`,
        camera: 'detail', focus: pinFocus,
        guide: guide(
          `Each louvre turns on a pin at each end that sits in a hole in the stile. The holes are ${pitch} mm apart (the pitch), so that when the louvres close each one overlaps the next by ${d.louvreOverlap} mm and blocks the light.`,
          {
            markingOut: [
              'Gauge a centre line down the inside edge of each stile, from the face side.',
              `Mark the first hole ${Math.round(louvreYs[0][0] - py)} mm up from the bottom of the stile, then every ${pitch} mm: ${nLouvres} holes per stile.`,
              'Mark one stile, then clamp it to the others and transfer the marks across with a square, or use a drilling jig set to the pitch.',
            ],
            how: [
              `Fit a ${d.pinDiameter} mm brad-point bit with a depth stop for ${d.pinIntoStile + 2} mm.`,
              'Drill every hole square to the edge, on the centre line. A drill stand or jig keeps them square.',
            ],
            checks: ['Push a pin into a few holes: they should all stand upright and the same height.'],
            safety: [SAFETY.drill],
            mistakes: [
              'Starting the holes from the top on some stiles and the bottom on others. Always measure from the bottom.',
              'Drilling off the centre line: the louvres will rub on the face of the frame. Use the gauge line and a brad-point bit.',
            ],
          },
        ),
      },
      {
        title: mt ? 'Cut the rails and tenons' : words.cutTitle, adds: railIds, joints: [],
        dimensions: [{ from: [panelX[0] + sw, py, 0], to: [panelX[0] + pw - sw, py, 0], label: `${Math.round(pw - 2 * sw)} rail shoulders${words.shoulderNote}` }],
        tools: mt ? ['Mortiser', 'Tenon saw', 'Router'] : words.cutTools,
        tip: words.cutTip,
        camera: 'front',
        guide: guide(
          'The rails hold the stiles apart and keep the panel square. Every rail must be exactly the same length, or the louvres will be too tight or too loose.',
          { markingOut: [`Cut the rails to ${Math.round(pw - 2 * sw)} mm between the shoulders${mt ? `, plus a ${tl} mm tenon each end` : ''}. Cut them all with a stop block on the saw so they match exactly.`] },
          fg.cut,
        ),
      },
      {
        title: 'Cut the louvres', adds: louvreIds, joints: [],
        dimensions: [{ from: [panelX[0] + sw + pc, louvreYs[0][0], zc], to: [panelX[0] + pw - sw - pc, louvreYs[0][0], zc], label: `${Math.round(louvreLen)} louvre length` }],
        tools: ['Louvre profile cutter', 'Mitre saw', `${d.pinDiameter} mm drill`],
        tip: `${nLouvres} louvres per panel, ${lw} × ${bt} mm, cut ${pc} mm short each end for running clearance.`,
        camera: 'iso',
        guide: guide(
          'Louvres are the slats that tilt. They are cut a little shorter than the gap between the stiles so they can turn without rubbing.',
          {
            markingOut: [
              `You need ${louvreIds.length} louvres in all (${nLouvres} per panel), each ${Math.round(louvreLen)} mm long: the gap between the stiles less ${pc} mm at each end.`,
              'Mark the centre of each end, halfway across the width and the thickness, for the pin hole.',
            ],
            how: [
              `Buy ready-profiled ${lw} × ${bt} mm louvre stock, or shape it with a louvre profile cutter in a router table: an oval section, thicker in the middle.`,
              'Cut them all to length on a mitre saw against a stop block, so every one is the same.',
              `Drill a ${d.pinDiameter} mm hole in the centre of each end, as deep as the pin is long less ${d.pinIntoStile} mm. A simple jig (a block with a hole in it) keeps every hole central.`,
              'Sand and finish the louvres now; it is much harder once they are in the panel.',
            ],
            checks: ['Lay a louvre between a pair of dry-fitted stiles: it should have a little play at each end.'],
            safety: [SAFETY.saw, SAFETY.router, SAFETY.dust],
            mistakes: ['Pin holes off centre: the louvre wobbles as it turns and will not close in line with its neighbours.'],
          },
        ),
      },
      {
        title: 'Fit the louvre pins', adds: pinIds, joints: pinLouvreJ,
        dimensions: [],
        tools: ['Pin setting tool', 'Mallet'],
        tip: `Tap a ${d.pinLength} mm pin into each louvre end, leaving ${d.pinIntoStile} mm proud.`,
        camera: 'detail', focus: pinFocus,
        guide: guide(
          'The pins are the pivots. They must all stick out the same amount so every louvre sits the same in the panel.',
          {
            how: [
              `Tap a ${d.pinLength} mm pin into each end of every louvre, using a pin setting tool (or a block drilled ${d.pinIntoStile} mm deep) so exactly ${d.pinIntoStile} mm stays proud.`,
              'Most louvre pins are plastic with a ridged end that grips in the louvre and a smooth end that turns in the stile. Check you have them the right way round.',
            ],
            checks: [`Measure a few pins: each should stand ${d.pinIntoStile} mm proud of the louvre end.`],
            safety: [],
            mistakes: ['Driving pins without a stop: some go in deeper and those louvres will fall out of their holes.'],
          },
        ),
      },
      {
        title: 'Assemble the panels', adds: fixingIds, joints: [...cornerJ, ...pinStileJ],
        dimensions: [{ from: [panelX[0], py, 0], to: [panelX[0] + pw, py, 0], label: `${Math.round(pw)} panel width` }],
        tools: mt ? ['Sash cramps', 'Glue', 'Square'] : [...words.assembleTools, 'Square'],
        tip: mt
          ? 'Glue the rail tenons, feed every louvre pin into its hole, then cramp the second stile on and check the diagonals.'
          : `Fix the rails to one stile first, feed every louvre pin into its hole, then join the second stile. ${words.assembleTip}`,
        camera: 'front',
        guide: guide(
          'This is the trickiest step: all the louvres have to be fed into their holes at the same time as the second stile goes on. A calm dry run first makes it easy.',
          {
            how: [
              `Lay one stile flat, holes up. ${mt ? 'Fit the rails into its mortises.' : 'Join the rails to it.'}`,
              'Push one end pin of every louvre into its hole in that stile.',
              'Lower the second stile on, starting at one end and guiding each louvre pin into its hole as you go. A helper is useful here.',
              'Close the joints with cramps across the rails.',
              `Do the whole thing dry first, then repeat with glue on the rail joints only. Keep glue away from the louvre pins.`,
            ],
          },
          fg.assemble,
          { checks: [`Every louvre should turn freely with a little resistance. Repeat for ${panels}.`] },
        ),
      },
      {
        title: tilt === 'front' ? 'Fit the tilt rods' : 'Fit the hidden tilt bars', adds: rodIds, joints: rodJ,
        dimensions: [],
        tools: tilt === 'front' ? ['Tilt rod staples', 'Staple tool'] : ['Hidden tilt bar', 'Screwdriver'],
        tip: 'Close all the louvres first so the rod goes on straight.',
        camera: tilt === 'front' ? 'front' : 'back',
        guide: guide(
          'The tilt rod links every louvre so moving one moves them all together.',
          {
            how: tilt === 'front'
              ? [
                'Close all the louvres and hold them closed with a strip of masking tape.',
                'Lay the tilt rod down the middle of the louvres, its top end just below the top rail.',
                'Fix one staple into the rod and one into the front edge of each louvre, linked together, using the staple tool so they all go in at the same depth.',
              ]
              : [
                'Close all the louvres and hold them closed with masking tape.',
                'Screw the hidden tilt bar to the back edge of the louvres, near one stile, following the maker\'s spacing.',
              ],
            checks: ['Remove the tape and move the rod or one louvre: all louvres should move together and close fully.'],
            safety: [],
            mistakes: ['Fitting the rod with the louvres open: they end up at slightly different angles and never close neatly.'],
          },
        ),
      },
      {
        title: frame === 'none' ? 'Check the recess' : `Make and fit the ${frame}`, adds: frameIds, joints: frameJ,
        dimensions: [{ from: [0, 0, 0], to: [W, 0, 0], label: `${W} recess width` }, { from: [0, 0, 0], to: [0, H, 0], label: `${H} recess height` }],
        tools: frame === 'none' ? ['Tape measure', 'Spirit level'] : ['Mitre saw', 'Drill/driver', 'Packers', 'Spirit level'],
        tip: 'Measure the recess width at top, middle and bottom; pack the frame so it is square even if the recess is not.',
        camera: 'iso',
        guide: guide(
          frame === 'none'
            ? 'With no frame, the panels hang straight off the recess, so the recess itself must be square and plumb.'
            : `The ${frame} gives the panels a square opening to hang in, whatever shape the window recess is. It also hides the gap round the edge.`,
          {
            markingOut: [
              `Measure the recess width at the top, middle and bottom and the height at both sides and the middle. The plan uses ${W} × ${H} mm; if any measurement is smaller, use the smallest.`,
              'Measure both diagonals of the recess so you know how far out of square it is.',
              ...(frame === 'none' ? [] : [`Cut the frame sides to ${H} mm and the head and sill to ${W - 2 * ft} mm to fit between them.`]),
            ],
            how: frame === 'none'
              ? ['Check the recess sides with a spirit level. If they are more than 3 mm out of plumb, fit a frame instead.']
              : [
                'Screw the head and sill between the sides with two 50 mm screws at each corner, pilot-drilled.',
                'Offer the frame into the recess. Slide packers behind the sides at each fixing point until the sides are plumb and the frame is square.',
                'Drill through the frame and packers into the wall, plug the holes, and screw the frame in. Do not over-tighten: that bends the frame round the packers.',
              ],
            checks: [CHECK.diagonals('the frame'), 'Check each frame side is plumb with a spirit level.'],
            safety: [SAFETY.electric, SAFETY.ladder],
            mistakes: [
              'Pushing the frame tight to an out-of-square recess so the frame is out of square too. Pack it square; the frame flange hides the gaps.',
              'Drilling near a socket or a light switch line without checking for cables.',
            ],
          },
        ),
      },
      {
        title: layout === 'bi-fold' ? 'Hinge the bi-fold pairs and hang them' : 'Hang the panels', adds: hingeIds, joints: hingeJ,
        dimensions: [],
        tools: ['Drill/driver', 'Hinge packers', `${g} mm spacers`],
        tip: layout === 'bi-fold'
          ? 'Hinge each pair together on the bench first, then hang each pair from its frame side.'
          : `Hang with ${g} mm spacers at the hinge side and ${tg} mm top and bottom.`,
        camera: 'front',
        guide: guide(
          'Hanging on spacers gives even gaps all round, so the panels open and close without rubbing.',
          {
            markingOut: ['Mark hinge positions about 100 mm from the top and bottom of each hinge stile (add a middle hinge on tall panels), on the stile and the frame together.'],
            how: [
              ...(layout === 'bi-fold' ? ['Lay each pair of panels face down, edge to edge with a spacer between them, and screw the hinges that join them.'] : []),
              'Screw the hinges to the panel first, pilot-drilling every hole.',
              `Stand the panel in the opening on ${tg} mm packers, with ${g} mm spacers at the hinge side, and screw the hinges to the frame${frame === 'none' ? ' or recess' : ''}.`,
              'Fit one screw per hinge first, check the panel swings and the gaps are even, then fit the rest.',
            ],
            checks: [`Gaps: ${g} mm at the hinge side, ${tg} mm top and bottom${np > 1 ? `, ${mg} mm where panels meet` : ''}. Open and close every panel: nothing should rub.`],
            safety: [SAFETY.drill],
            mistakes: ['Driving all the screws before checking the swing: if it binds, you have to fill and redrill the holes.'],
          },
        ),
      },
      {
        title: 'Adjust and finish', adds: [], joints: [],
        dimensions: [],
        tools: ['Screwdriver', 'Tension screw key'],
        tip: 'Set the louvre tension so blades stay where you put them, and even up the meeting gap.',
        camera: 'iso',
        guide: guide(
          'Small adjustments make the difference between shutters that feel cheap and ones that feel solid.',
          {
            how: [
              'Tighten the tension screws in the stile edge (if fitted) until the louvres stay at any angle without drooping, but still move easily.',
              'Adjust the hinges or add thin hinge packers so the gaps are even and the panels close flat.',
              'Fit magnetic catches where panels meet or close against the frame.',
            ],
            checks: ['Every louvre stays put at any angle, and all panels close flat with even gaps.'],
            safety: [],
            mistakes: ['Over-tightening the tension so the louvres are stiff and the pins wear.'],
          },
        ),
      },
    ];

    return {
      templateId: this.id,
      overall: { width: W, height: H, depth },
      parts,
      joints,
      steps: finishSteps(this.id, steps),
      beforeYouStart: beforeYouStart([
        'Measure the window recess before you buy timber: width at the top, middle and bottom, height at both sides. Use the smallest.',
        'Check the window handles and catches will clear the shutters when the louvres are open.',
        `There are a lot of identical parts (${louvreIds.length} louvres). Set up stop blocks and jigs once and cut every matching part in one go.`,
      ]),
    };
  }
}
