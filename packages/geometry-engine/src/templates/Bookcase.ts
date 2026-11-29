import { Template } from '../Template';
import { cutListFromModel, placePart, Orientation } from '../assembly';
import {
  AssemblyModel,
  BuildResult,
  BuildStep,
  Joint,
  PartCategory,
  PartInstance,
  TemplateInput,
  Vec3,
} from '@carpenters-mate/shared-types';
import { InputError, pickAdvanced, resolveInputs } from '../inputs';
import { buttJoin, dowelSize, joinCorner, joinSelect, joinWording, pickJoin, pocketScrewLength, throughScrewSize } from '../joinery';
import type { ButtMethod } from '../joinery';
import type { JoinMethod } from '@carpenters-mate/shared-types';

/** Sheet carcasses can't take a mortise and tenon. */
const CARCASS_JOINS: JoinMethod[] = ['dowel', 'pocket-screw', 'screw'];
const FRAME_JOINS: JoinMethod[] = ['pocket-screw', 'dowel', 'mortise-tenon', 'screw'];

/**
 * Face-frame bookcase on a platform, with a skirting board and facia.
 *
 * Layout (x right, y up, z front to back; origin bottom-left-front of the
 * whole piece, skirting included):
 *  - Platform: a box of front, back and two sides the carcass sits on.
 *  - Carcass: full-height sides on the platform; top, bottom and a fixed
 *    middle shelf (3 or more shelves) between them with the chosen join;
 *    the back fits between the sides behind them. The other shelves sit on
 *    shelf pins.
 *  - Face frame on the front: full-height stiles, a top rail and a deep
 *    bottom rail that covers the platform, joined with the chosen method.
 *  - Skirting across the front and returned down both sides; a top facia
 *    and, with the full facia, a solid lipping on every shelf.
 *
 * The cut list is derived from the 3D model so the two can never disagree.
 */
export class Bookcase implements Template {
  readonly id = 'bookcase';
  readonly name = 'Face-Frame Bookcase';
  readonly description = 'Traditional construction with skirt, platform & facia';
  readonly inputs: TemplateInput[] = [
    { key: 'H', label: 'Overall Height', unit: 'mm', default: 1800, min: 600, max: 2700 },
    { key: 'W', label: 'Width', unit: 'mm', default: 900, min: 300, max: 2000 },
    { key: 'D', label: 'Depth', unit: 'mm', default: 300, min: 150, max: 600 },
    { key: 'timberThickness', label: 'Side Thickness', unit: 'mm', default: 25, min: 12, max: 40 },
    { key: 'skirtHeight', label: 'Skirt Height', unit: 'mm', default: 150, min: 0, max: 300, hint: 'Skirting across the front and sides; 0 = none' },
    { key: 'platformHeight', label: 'Platform Height', unit: 'mm', default: 50, min: 0, max: 300, hint: 'Base the carcass sits on; 0 = straight on the floor' },
    { key: 'shelfCount', label: 'Shelves', unit: 'qty', default: 4, min: 0, max: 12 },
    // ── Advanced ──
    { key: 'stileWidth', label: 'Face Frame Stile Width', unit: 'mm', default: 40, min: 25, max: 120, advanced: true },
    { key: 'railWidth', label: 'Face Frame Top Rail Width', unit: 'mm', default: 40, min: 25, max: 200, advanced: true },
    { key: 'topBottomThickness', label: 'Top / Bottom Thickness', unit: 'mm', default: 25, min: 12, max: 40, advanced: true },
    { key: 'shelfThickness', label: 'Shelf Thickness', unit: 'mm', default: 25, min: 12, max: 40, advanced: true },
    { key: 'backThickness', label: 'Back Thickness', unit: 'mm', default: 6, min: 3, max: 18, advanced: true },
    { key: 'skirtThickness', label: 'Skirt Thickness', unit: 'mm', default: 18, min: 9, max: 30, advanced: true },
    { key: 'faciaThickness', label: 'Facia Thickness', unit: 'mm', default: 12, min: 6, max: 25, advanced: true, hint: 'Top facia and shelf lipping' },
    { key: 'faciaWidth', label: 'Top Facia Width', unit: 'mm', default: 30, min: 15, max: 150, advanced: true },
    { key: 'shelfClearance', label: 'Shelf Clearance', unit: 'mm', default: 2, min: 0, max: 6, advanced: true, hint: 'Total side-to-side play' },
  ];
  readonly selects = [
    {
      key: 'facia',
      label: 'Facia',
      options: [
        { value: 'full', label: 'Top + shelf lipping' },
        { value: 'top', label: 'Top only' },
        { value: 'none', label: 'None' },
      ],
      default: 'full',
    },
    joinSelect('carcassJoints', 'Carcass Joints', CARCASS_JOINS, 'dowel'),
    joinSelect('frameJoints', 'Face Frame Joints', FRAME_JOINS, 'pocket-screw'),
  ];
  readonly defaults = {
    stileWidth: 40, railWidth: 40, topBottomThickness: 25, shelfThickness: 25, backThickness: 6,
    skirtThickness: 18, faciaThickness: 12, faciaWidth: 30, shelfClearance: 2,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const model = this.model(inputs, selects);
    return { templateId: this.id, inputs, selects, defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) }, cutList: cutListFromModel(model) };
  }

  model(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const v = resolveInputs(this.inputs, inputs);
    const { H, W, D, timberThickness: t, skirtHeight: skH, platformHeight: P } = v;
    const {
      stileWidth: sw, railWidth: rw, topBottomThickness: tb, shelfThickness: sh, backThickness: bk,
      skirtThickness, faciaThickness, faciaWidth, shelfClearance,
    } = { ...this.defaults, ...v };
    const shelves = Math.round(v.shelfCount);
    const facia = ['full', 'top', 'none'].includes(selects?.facia) ? selects.facia : 'full';
    const carcassJoin = pickJoin(selects?.carcassJoints, CARCASS_JOINS, 'dowel') as ButtMethod;
    const frameJoin = pickJoin(selects?.frameJoints, FRAME_JOINS, 'pocket-screw');
    const tl = Math.min(30, sw - 10); // face-frame tenon length
    const fixedWith: Record<JoinMethod, string> = { dowel: 'doweled', 'pocket-screw': 'pocket-screwed', screw: 'screwed', 'mortise-tenon': 'mortise and tenoned' };

    const sk = skH > 0 ? skirtThickness : 0;
    const ft = facia === 'none' ? 0 : faciaThickness;
    const lip = facia === 'full' ? faciaThickness : 0;
    const innerW = W - 2 * t;
    const innerBottom = P + tb;
    const innerH = H - P - 2 * tb;
    const bottomRailW = Math.max(rw, P + tb);

    // ── Checks ─────────────────────────────────────────────────────────────
    if (sw < t) throw new InputError('stileWidth', `Face frame stiles (${sw} mm) must be at least as wide as the sides are thick (${t} mm)`);
    if (W - 2 * sw < 150) throw new InputError('stileWidth', `Face frame stiles (2 × ${sw} mm) leave less than 150 mm of opening in a ${W} mm bookcase`);
    if (bk >= D / 3) throw new InputError('backThickness', `Back (${bk} mm) is too thick for a ${D} mm deep bookcase`);
    if (2 * t >= D) throw new InputError('timberThickness', `Sides (${t} mm) are too thick for a ${D} mm deep platform`);
    if (innerH < 200) throw new InputError('platformHeight', `Platform (${P} mm) and top and bottom (2 × ${tb} mm) leave less than 200 mm inside a ${H} mm bookcase`);
    if (H - bottomRailW - rw < 200) throw new InputError('railWidth', `Face frame rails leave less than 200 mm of opening in a ${H} mm bookcase`);
    if (shelves * (sh + 60) > innerH) throw new InputError('shelfCount', `${shelves} shelves of ${sh} mm don't leave room for books in ${Math.round(innerH)} mm of inside height`);

    // ── Layout ─────────────────────────────────────────────────────────────
    const x0 = sk; // side skirts sit outside the carcass
    const F = Math.max(sk, ft); // skirt and facia sit in front of the face frame
    const z0 = F + t; // carcass front, behind the face frame
    const tbDepth = D - bk;
    const E = Math.max(W, H) * 0.4;

    const parts: PartInstance[] = [];
    const add = (
      p: {
        id: string; partSpecId: string; name: string; specName?: string; category: PartCategory;
        material: string; length: number; width: number; thickness: number;
        group: string; explode: Vec3; notes?: string;
      },
      min: Vec3,
      o: Orientation,
    ) => {
      const { length, width, thickness, ...rest } = p;
      parts.push(placePart({ ...rest, size: { length, width, thickness }, features: [] }, min, o));
      return p.id;
    };
    const part = (id: string) => parts.find((p) => p.id === id)!;
    const ply = { category: 'sheet' as const, material: 'plywood' };
    const pine = { category: 'solid' as const, material: 'pine' };
    const joints: Joint[] = [];
    const j = (id: string, type: Joint['type'], a: string, b: string, dims: Record<string, number> = {}) => {
      joints.push({ id, type, parts: [a, b], dims });
      return id;
    };

    // ── Platform ───────────────────────────────────────────────────────────
    const platformIds: string[] = [];
    const platformJ: string[] = [];
    if (P > 0) {
      const rail = { ...ply, partSpecId: 'platform-rail', specName: 'Platform front and back', length: W, width: P, thickness: t, group: 'platform', explode: [0, -E * 0.35, 0] as Vec3 };
      const side = { ...ply, partSpecId: 'platform-side', specName: 'Platform sides', length: D - 2 * t, width: P, thickness: t, group: 'platform', explode: [0, -E * 0.35, 0] as Vec3, notes: 'Between the front and back' };
      platformIds.push(
        add({ ...rail, id: 'platform-front', name: 'Platform front' }, [x0, 0, z0], 'XYZ'),
        add({ ...rail, id: 'platform-back', name: 'Platform back' }, [x0, 0, z0 + D - t], 'XYZ'),
        add({ ...side, id: 'platform-side-l', name: 'Platform left side' }, [x0, 0, z0 + t], 'ZYX'),
        add({ ...side, id: 'platform-side-r', name: 'Platform right side' }, [x0 + W - t, 0, z0 + t], 'ZYX'),
      );
      for (const s of ['l', 'r']) for (const r of ['front', 'back']) platformJ.push(j(`j-platform-${s}-${r}`, 'screw', `platform-side-${s}`, `platform-${r}`, { count: 2, length: 50 }));
    }

    // ── Carcass ────────────────────────────────────────────────────────────
    const side = { ...ply, partSpecId: 'case-side', specName: 'Side panels', length: H - P, width: D, thickness: t, group: 'carcass', notes: 'Full height, drill shelf-pin holes' };
    add({ ...side, id: 'case-side-l', name: 'Left side', explode: [-E * 0.6, 0, 0] }, [x0, P, z0], 'YZX');
    add({ ...side, id: 'case-side-r', name: 'Right side', explode: [E * 0.6, 0, 0] }, [x0 + W - t, P, z0], 'YZX');
    const between = `Between sides, ${fixedWith[carcassJoin]}`;
    add({ ...ply, id: 'case-bottom', partSpecId: 'case-bottom', name: 'Bottom', length: innerW, width: tbDepth, thickness: tb, group: 'carcass', explode: [0, -E * 0.15, 0], notes: `${between}; sits on the platform` }, [x0 + t, P, z0], 'XZY');
    add({ ...ply, id: 'case-top', partSpecId: 'case-top', name: 'Top', length: innerW, width: tbDepth, thickness: tb, group: 'carcass', explode: [0, E * 0.4, 0], notes: between }, [x0 + t, H - tb, z0], 'XZY');
    add({ id: 'case-back', partSpecId: 'case-back', name: 'Back panel', category: 'sheet', material: 'mdf', length: H - P, width: innerW, thickness: bk, group: 'back', explode: [0, 0, E], notes: 'Between sides, screwed to top and bottom' }, [x0 + t, P, z0 + tbDepth], 'YXZ');

    // ── Shelves: the middle one fixed when there are 3 or more ─────────────
    const fixedIndex = shelves >= 3 ? Math.floor((shelves - 1) / 2) : -1;
    const shelfY = (i: number) => Math.round(innerBottom + ((i + 1) * innerH) / (shelves + 1) - sh / 2);
    const adjustable: string[] = [];
    const lipIds: string[] = [];
    const lipJ: string[] = [];
    const shelfDepth = tbDepth - lip;
    const adjLen = innerW - shelfClearance;
    for (let i = 0; i < shelves; i++) {
      const fixed = i === fixedIndex;
      const id = fixed ? 'shelf-fixed' : `shelf-${i + 1}`;
      const x = fixed ? x0 + t : x0 + t + shelfClearance / 2;
      const len = fixed ? innerW : adjLen;
      add({
        ...ply, id, partSpecId: fixed ? 'shelf-fixed' : 'shelf', specName: fixed ? 'Fixed shelf' : 'Adjustable shelves',
        name: fixed ? 'Fixed shelf' : `Shelf ${i + 1}`, length: len, width: shelfDepth, thickness: sh, group: 'shelves',
        explode: [0, 0, -E * (fixed ? 0.4 : 0.8)], notes: fixed ? `Stiffens the sides; ${between.toLowerCase()}` : 'Adjustable, on shelf pins',
      }, [x, shelfY(i), z0 + lip], 'XZY');
      if (fixed) continue;
      adjustable.push(id);
    }
    if (lip > 0) {
      for (let i = 0; i < shelves; i++) {
        const fixed = i === fixedIndex;
        const sid = fixed ? 'shelf-fixed' : `shelf-${i + 1}`;
        const s = part(sid);
        const id = `${sid}-lip`;
        lipIds.push(add({
          ...pine, id, partSpecId: fixed ? 'shelf-fixed-lip' : 'shelf-lip', specName: fixed ? 'Fixed shelf lipping' : 'Shelf lipping',
          name: `${s.name} lipping`, length: s.size.length, width: sh, thickness: lip, group: 'shelves',
          explode: [0, 0, -E * (fixed ? 0.55 : 0.95)], notes: 'Glued and pinned to the front edge',
        }, [s.position[0] - s.size.length / 2, shelfY(i), z0], 'XYZ'));
        lipJ.push(j(`j-${id}`, 'glue-pin', id, sid, { pinLength: 25, spacing: 200 }));
      }
    }

    // ── Face frame ─────────────────────────────────────────────────────────
    const stile = { ...pine, partSpecId: 'face-stile', specName: 'Face frame stiles', length: H, width: sw, thickness: t, group: 'face-frame', explode: [0, 0, -E * 1.3] as Vec3, notes: 'Full height, floor to top' };
    add({ ...stile, id: 'face-stile-l', name: 'Left stile' }, [x0, 0, F], 'YXZ');
    add({ ...stile, id: 'face-stile-r', name: 'Right stile' }, [x0 + W - sw, 0, F], 'YXZ');
    const railLen = W - 2 * sw;
    const frameMT = frameJoin === 'mortise-tenon';
    const frameNote = frameMT ? `Tenoned into the stiles (+${tl} mm each end)` : `${fixedWith[frameJoin][0].toUpperCase()}${fixedWith[frameJoin].slice(1)} between stiles`;
    add({ ...pine, id: 'face-rail-top', partSpecId: 'face-rail-top', name: 'Top rail', length: railLen, width: rw, thickness: t, group: 'face-frame', explode: [0, 0, -E * 1.3], notes: frameNote }, [x0 + sw, H - rw, F], 'XYZ');
    add({ ...pine, id: 'face-rail-bottom', partSpecId: 'face-rail-bottom', name: 'Bottom rail', length: railLen, width: bottomRailW, thickness: t, group: 'face-frame', explode: [0, 0, -E * 1.3], notes: `Covers the platform; ${frameNote[0].toLowerCase()}${frameNote.slice(1)}` }, [x0 + sw, 0, F], 'XYZ');

    // ── Skirting and facia ─────────────────────────────────────────────────
    const trimIds: string[] = [];
    const trimJ: string[] = [];
    if (skH > 0) {
      trimIds.push(add({ ...pine, id: 'skirt-front', partSpecId: 'skirt-front', name: 'Front skirting', length: W + 2 * sk, width: skH, thickness: sk, group: 'skirting', explode: [0, 0, -E * 1.8], notes: 'Runs past the sides to cover the returns' }, [0, 0, F - sk], 'XYZ'));
      trimJ.push(j('j-skirt-front', 'glue-pin', 'skirt-front', 'face-rail-bottom', { pinLength: 40, spacing: 200 }));
      const sideSkirt = { ...pine, partSpecId: 'skirt-side', specName: 'Side skirting returns', length: z0 + D - F, width: skH, thickness: sk, group: 'skirting', notes: 'Scribe the back end to the wall' };
      trimIds.push(add({ ...sideSkirt, id: 'skirt-side-l', name: 'Left skirting return', explode: [-E * 0.9, 0, 0] }, [0, 0, F], 'ZYX'));
      trimIds.push(add({ ...sideSkirt, id: 'skirt-side-r', name: 'Right skirting return', explode: [E * 0.9, 0, 0] }, [x0 + W, 0, F], 'ZYX'));
      for (const s of ['l', 'r']) {
        const behind = P > 0 && skH <= P ? `platform-side-${s}` : `case-side-${s}`;
        trimJ.push(j(`j-skirt-side-${s}`, 'glue-pin', `skirt-side-${s}`, behind, { pinLength: 40, spacing: 200 }));
      }
    }
    if (ft > 0) {
      trimIds.push(add({ ...pine, id: 'facia-top', partSpecId: 'facia-top', name: 'Top facia', length: W, width: faciaWidth, thickness: ft, group: 'facia', explode: [0, E * 0.2, -E * 1.8], notes: 'Moulded front edge trim, flush with the sides' }, [x0, H - faciaWidth, F - ft], 'XYZ'));
      trimJ.push(j('j-facia-top', 'glue-pin', 'facia-top', 'face-rail-top', { pinLength: 30, spacing: 200 }));
    }

    // ── Carcass joints: pocket holes underneath the bottom and fixed shelf, on top of the top ──
    const carcassFix: Record<'bottom' | 'top' | 'shelf', string[]> = { bottom: [], top: [], shelf: [] };
    const carcassJ: Record<'bottom' | 'top' | 'shelf', string[]> = { bottom: [], top: [], shelf: [] };
    const panels: ['bottom' | 'top' | 'shelf', string, 1 | -1][] = [['bottom', 'case-bottom', -1], ['top', 'case-top', 1], ...(fixedIndex >= 0 ? [['shelf', 'shelf-fixed', -1] as ['shelf', string, -1]] : [])];
    for (const [key, panel, hidden] of panels) {
      for (const s of ['l', 'r'] as const) {
        const { joint, fixings } = buttJoin(carcassJoin, { id: `j-${panel}-${s}`, rail: part(panel), post: part(`case-side-${s}`), end: s === 'l' ? 'left' : 'right', hidden });
        joints.push(joint);
        parts.push(...fixings);
        carcassJ[key].push(joint.id);
        carcassFix[key].push(...fixings.map((f) => f.id));
      }
    }
    if (P > 0) carcassJ.bottom.push(j('j-case-platform', 'screw', 'case-bottom', 'platform-front', { count: 4, length: 50 }));

    // ── Face-frame corners: pocket holes on the back face, against the carcass ──
    const frameFix: string[] = [];
    const frameJ: string[] = [];
    for (const [rail, width] of [['face-rail-top', rw], ['face-rail-bottom', bottomRailW]] as const) {
      for (const s of ['l', 'r'] as const) {
        const { joint, fixings } = joinCorner(frameJoin, { id: `j-${rail}-${s}`, rail: part(rail), post: part(`face-stile-${s}`), end: s === 'l' ? 'left' : 'right', hidden: 1 },
          { length: tl, width: Math.round(width * 0.75), thickness: Math.round(t / 3) });
        joints.push(joint);
        parts.push(...fixings);
        frameJ.push(joint.id);
        frameFix.push(...fixings.map((f) => f.id));
      }
    }
    const backJ = [j('j-back-top', 'screw', 'case-back', 'case-top', { gauge: 4, length: 16, spacing: 150 }), j('j-back-bottom', 'screw', 'case-back', 'case-bottom', { gauge: 4, length: 16, spacing: 150 })];
    const attachJ = ['l', 'r'].map((s) => j(`j-face-side-${s}`, 'glue-pin', `face-stile-${s}`, `case-side-${s}`, { pinLength: 40, spacing: 200 }));
    const pinJ = adjustable.map((id) => j(`j-${id}-pins`, 'shelf-pin', id, 'case-side-l', { diameter: 5, count: 4 }));

    // ── Build steps ────────────────────────────────────────────────────────
    const back = z0 + D;
    const carcassTools: Record<ButtMethod, string[]> = {
      dowel: ['Dowel jig', `${dowelSize(tb, t).diameter} mm drill bit`, 'Wood glue', 'Sash cramps'],
      'pocket-screw': ['Pocket-hole jig', `${pocketScrewLength(tb)} mm pocket screws`, 'Wood glue', 'Sash cramps'],
      screw: ['Drill/driver', 'Countersink bit', `${throughScrewSize(tb, t).gauge.toFixed(1)} × ${throughScrewSize(tb, t).length} mm screws`, 'Wood glue', 'Sash cramps'],
    };
    const carcassHow: Record<ButtMethod, string> = {
      dowel: 'Drill the dowel holes with a jig so the faces stay flush.',
      'pocket-screw': 'Drill the pocket holes underneath the bottom and on top of the top, where they will be hidden.',
      screw: 'Screw through the sides into the panel edges; pilot-drill so the edges do not split.',
    };
    const fw = joinWording(frameJoin, { tenonLength: tl, T: t, postDepth: sw, railWidth: rw });
    const steps: Omit<BuildStep, 'n'>[] = [];
    if (P > 0) {
      steps.push({
        title: 'Build the platform', adds: platformIds, joints: platformJ,
        dimensions: [{ from: [x0, P, z0], to: [x0 + W, P, z0], label: `${W} platform width` }, { from: [x0, P, z0], to: [x0, P, back], label: `${D} platform depth` }],
        tools: ['Drill/driver', '50 mm screws', 'Spirit level', 'Packers'],
        tip: 'Set the platform in place and pack it level first: the whole bookcase takes its level from here.',
        camera: 'iso',
      });
    }
    steps.push(
      {
        title: 'Prepare the sides', adds: ['case-side-l', 'case-side-r'], joints: [],
        dimensions: [{ from: [x0, P, z0], to: [x0, H, z0], label: `${H - P} side height` }, { from: [x0, P, z0], to: [x0, P, back], label: `${D} side depth` }],
        tools: ['Tape measure', 'Square', 'Shelf-pin jig', '5 mm drill bit'],
        tip: 'Drill the shelf-pin holes while the sides are flat on the bench, and mark them as a mirrored pair.',
        camera: 'iso',
      },
      {
        title: 'Fix the bottom', adds: ['case-bottom', ...carcassFix.bottom], joints: carcassJ.bottom,
        dimensions: [{ from: [x0 + t, P, z0], to: [x0 + W - t, P, z0], label: `${innerW} inside width` }],
        tools: carcassTools[carcassJoin],
        tip: `Keep the bottom flush with the front edges of the sides; it stops ${bk} mm short at the back for the back panel. ${carcassHow[carcassJoin]}`,
        camera: 'iso',
      },
      {
        title: fixedIndex >= 0 ? 'Fix the top and the middle shelf' : 'Fix the top', adds: ['case-top', ...carcassFix.top, ...(fixedIndex >= 0 ? ['shelf-fixed', ...carcassFix.shelf] : [])],
        joints: [...carcassJ.top, ...carcassJ.shelf],
        dimensions: [{ from: [x0, H, z0], to: [x0 + W, H, z0], label: `${W} overall width` }],
        tools: carcassTools[carcassJoin],
        tip: `${fixedIndex >= 0 ? 'The fixed shelf ties the sides together halfway up so they cannot bow. ' : ''}Measure both diagonals before the glue grabs; they should match to within 1 mm.`,
        camera: 'iso',
      },
      {
        title: 'Fit the back panel', adds: ['case-back'], joints: backJ,
        dimensions: [{ from: [x0 + t, P, back], to: [x0 + t, H, back], label: `${H - P} back height` }],
        tools: ['Drill/driver', '4 × 16 mm screws'],
        tip: 'The back squares the carcass. Fix one corner, check the diagonals, then screw the rest.',
        camera: 'back',
      },
      {
        title: 'Build the face frame', adds: ['face-stile-l', 'face-stile-r', 'face-rail-top', 'face-rail-bottom', ...frameFix], joints: frameJ,
        dimensions: [
          { from: [x0 + sw, bottomRailW, F], to: [x0 + W - sw, bottomRailW, F], label: `${railLen} opening width${frameMT ? ` (rails ${railLen + 2 * tl} with tenons)` : ''}` },
          { from: [x0 + sw, bottomRailW, F], to: [x0 + sw, H - rw, F], label: `${H - rw - bottomRailW} opening height` },
        ],
        tools: [...new Set([...fw.cutTools, ...fw.assembleTools])],
        tip: frameJoin === 'pocket-screw' ? 'Drill the pocket holes on the back face of the rails so they are hidden.' : `${fw.cutTip} ${fw.assembleTip}`,
        camera: 'front',
      },
      {
        title: 'Attach the face frame', adds: [], joints: attachJ,
        dimensions: [{ from: [x0, 0, F], to: [x0, 0, back], label: `${D + t} carcass depth with frame` }],
        tools: ['Wood glue', 'Pin nailer', 'Clamps'],
        tip: 'Line the stiles up flush with the outside faces of the sides; the bottom rail runs down to the floor in front of the platform.',
        camera: 'iso',
      },
    );
    if (adjustable.length || lipIds.length) {
      steps.push({
        title: lipIds.length ? 'Lip and fit the shelves' : 'Fit the shelves', adds: [...adjustable, ...lipIds], joints: [...lipJ, ...pinJ],
        dimensions: [{ from: [x0 + t, shelfY(0), z0], to: [x0 + W - t, shelfY(0), z0], label: `${adjLen} shelf length` }],
        tools: [...(lipIds.length ? ['Wood glue', 'Pin nailer', 'Block plane'] : []), ...(adjustable.length ? ['Shelf pins'] : [])],
        tip: `${lipIds.length ? `Glue the ${lip} mm lipping to each shelf front and plane it flush. ` : ''}${adjustable.length ? `Adjustable shelves are ${shelfClearance} mm shorter than the inside width so they drop in easily.` : ''}`.trim(),
        camera: 'front',
      });
    }
    if (trimIds.length) {
      steps.push({
        title: skH > 0 && ft > 0 ? 'Fit the skirting and facia' : skH > 0 ? 'Fit the skirting' : 'Fit the facia', adds: trimIds, joints: trimJ,
        dimensions: skH > 0 ? [{ from: [0, skH, F - sk], to: [W + 2 * sk, skH, F - sk], label: `${W + 2 * sk} skirting length` }] : [],
        tools: ['Mitre saw', 'Pin nailer', 'Wood glue', 'Scribing block'],
        tip: skH > 0 ? 'Match the skirting to the room. The front board runs past the sides to cover the ends of the returns; scribe the returns to the wall.' : 'Pin the facia along the top rail, flush with the top.',
        camera: 'iso',
      });
    }

    return {
      templateId: this.id,
      overall: { width: W + 2 * x0, height: H, depth: z0 + D },
      parts,
      joints,
      steps: steps.map((s, i) => ({ n: i + 1, ...s })),
    };
  }
}
