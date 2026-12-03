import { Template } from '../Template';
import { bookcaseAnnotations } from '../modelAnnotations';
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
import { beforeYouStart, carcassJoinGuide, CHECK, finishSteps, frameJoinGuide, guide, SAFETY } from '../guidance';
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
    const m = this.buildModel(inputs, selects);
    return { ...m, annotations: bookcaseAnnotations(m) };
  }

  private buildModel(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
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
    const cg = carcassJoinGuide(carcassJoin, tb, t);
    const fg = frameJoinGuide(frameJoin, { T: t, postDepth: sw, railWidth: rw, tenonLength: tl, frame: 'face frame' });
    const steps: Omit<BuildStep, 'n'>[] = [];
    if (P > 0) {
      steps.push({
        title: 'Build the platform', adds: platformIds, joints: platformJ,
        dimensions: [{ from: [x0, P, z0], to: [x0 + W, P, z0], label: `${W} platform width` }, { from: [x0, P, z0], to: [x0, P, back], label: `${D} platform depth` }],
        tools: ['Drill/driver', '50 mm screws', 'Spirit level', 'Packers'],
        tip: 'Set the platform in place and pack it level first: the whole bookcase takes its level from here.',
        camera: 'iso',
        guide: guide(
          'The platform is a simple open box the bookcase stands on. Floors are rarely level, and a tall bookcase that leans looks wrong and can tip, so you level this first and everything above follows.',
          {
            markingOut: [
              `Cut the front and back to ${W} × ${P} mm and the two sides to ${D - 2 * t} × ${P} mm. The sides fit between the front and back.`,
            ],
            how: [
              'Stand the four pieces on edge on a flat surface, sides between the front and back.',
              'Drill and countersink two holes through the front and back into the end of each side, then pilot into the sides and screw together with 50 mm screws.',
              'Set the platform where the bookcase will stand, tight to the wall. Lay a level across it both ways and slide packers under the low corners until it is level.',
            ],
            checks: [CHECK.diagonals('the platform'), CHECK.level],
            safety: [SAFETY.drill],
            mistakes: ['Levelling the bookcase later instead: packers under a tall, loaded bookcase are hard to get right and show.'],
          },
        ),
      });
    }
    steps.push(
      {
        title: 'Prepare the sides', adds: ['case-side-l', 'case-side-r'], joints: [],
        dimensions: [{ from: [x0, P, z0], to: [x0, H, z0], label: `${H - P} side height` }, { from: [x0, P, z0], to: [x0, P, back], label: `${D} side depth` }],
        tools: ['Tape measure', 'Square', 'Shelf-pin jig', '5 mm drill bit'],
        tip: 'Drill the shelf-pin holes while the sides are flat on the bench, and mark them as a mirrored pair.',
        camera: 'iso',
        guide: guide(
          'The sides set the height and depth of the bookcase. Shelf-pin holes are far easier to drill now, while the sides are flat, than inside the finished box.',
          {
            markingOut: [
              `Cut both sides to ${H - P} × ${D} mm${P > 0 ? `; they stand on the ${P} mm platform` : ''}.`,
              'Lay them next to each other, inside faces up and front edges together, so they mirror each other. Write L, R and FRONT on each.',
              ...(fixedIndex >= 0 ? [`Mark where the fixed middle shelf goes, ${shelfY(fixedIndex) - P} mm up from the bottom of each side, and leave that area free of pin holes.`] : []),
              `Mark two rows of shelf-pin holes about 37 mm in from the front and back edges (the back edge is where the ${bk} mm back panel sits).`,
            ],
            how: [
              'Clamp the shelf-pin jig with its fence on the front edge and its end against the bottom of the side.',
              `Drill 5 mm holes about 10 mm deep with a depth stop: the side is only ${t} mm thick.`,
              'Drill the back row, then the other side, always working from the bottom end and front edge.',
            ],
            checks: ['Hold the sides together, inside faces touching: the holes should line up exactly.'],
            safety: [SAFETY.drill],
            mistakes: [
              'Drilling both sides the same way round, so one has its holes on the outside. Lay them out as a mirrored pair first.',
              'Drilling right through. Test the depth stop on an offcut.',
            ],
          },
        ),
      },
      {
        title: 'Fix the bottom', adds: ['case-bottom', ...carcassFix.bottom], joints: carcassJ.bottom,
        dimensions: [{ from: [x0 + t, P, z0], to: [x0 + W - t, P, z0], label: `${innerW} inside width` }],
        tools: carcassTools[carcassJoin],
        tip: `Keep the bottom flush with the front edges of the sides; it stops ${bk} mm short at the back for the back panel. ${carcassHow[carcassJoin]}`,
        camera: 'iso',
        guide: guide(
          'The bottom joins the two sides and sets the inside width, which every shelf is cut to.',
          { markingOut: [`Cut the bottom to ${innerW} × ${tbDepth} mm: the width less both sides (${W} − 2 × ${t}).`] },
          cg,
          {
            how: [
              `Set the bottom level with the bottom ends of the sides and flush with their front edges. It is ${bk} mm shorter than the sides at the back to leave room for the back panel.`,
              ...(P > 0 ? ['Stand the carcass on the platform and screw down through the bottom into the platform front and back.'] : []),
            ],
            checks: [CHECK.squareCorner],
            safety: [SAFETY.glue],
            mistakes: ['Pushing the bottom to the back. The gap belongs at the back; the front must be flush.'],
          },
        ),
      },
      {
        title: fixedIndex >= 0 ? 'Fix the top and the middle shelf' : 'Fix the top', adds: ['case-top', ...carcassFix.top, ...(fixedIndex >= 0 ? ['shelf-fixed', ...carcassFix.shelf] : [])],
        joints: [...carcassJ.top, ...carcassJ.shelf],
        dimensions: [{ from: [x0, H, z0], to: [x0 + W, H, z0], label: `${W} overall width` }],
        tools: carcassTools[carcassJoin],
        tip: `${fixedIndex >= 0 ? 'The fixed shelf ties the sides together halfway up so they cannot bow. ' : ''}Measure both diagonals before the glue grabs; they should match to within 1 mm.`,
        camera: 'iso',
        guide: guide(
          `With the top on, the carcass becomes a rigid box.${fixedIndex >= 0 ? ' On a tall bookcase the fixed middle shelf stops the sides bowing out under the weight of books.' : ''} Get it square now: once the glue sets, it stays that shape.`,
          { markingOut: [`Cut the top to ${innerW} × ${tbDepth} mm, the same as the bottom${fixedIndex >= 0 ? `, and the fixed shelf to ${innerW} mm long` : ''}.`] },
          cg,
          {
            how: ['Fit the top flush with the top ends and front edges of the sides, the same way as the bottom.'],
            checks: [
              CHECK.diagonals('the front of the carcass'),
              `Measure the inside width at the top, middle and bottom. All should be ${innerW} mm; if the middle is less, the cramps are bowing the sides.`,
            ],
            safety: [SAFETY.heavy],
            mistakes: ['Leaving the diagonal check until the glue has set.'],
          },
        ),
      },
      {
        title: 'Fit the back panel', adds: ['case-back'], joints: backJ,
        dimensions: [{ from: [x0 + t, P, back], to: [x0 + t, H, back], label: `${H - P} back height` }],
        tools: ['Drill/driver', '4 × 16 mm screws'],
        tip: 'The back squares the carcass. Fix one corner, check the diagonals, then screw the rest.',
        camera: 'back',
        guide: guide(
          'Without a back, a tall box can lean sideways (rack). The back, fixed while the box is square, locks it square.',
          {
            markingOut: [
              `Cut the back to ${H - P} × ${innerW} mm, using a factory corner of the sheet for one corner.`,
              'Pencil a line on the outside of the back over the middle of the top and bottom edges (and the fixed shelf) so the screws hit them.',
            ],
            how: [
              'Lay the carcass on its front. Drop the back in between the sides against the back edges of the top and bottom.',
              'Pilot-drill and drive one 4 × 16 mm screw at a corner, check the diagonals, push the box square, then screw the opposite corner.',
              'Fix the rest about 150 mm apart.',
            ],
            checks: [CHECK.diagonals('the back')],
            safety: [SAFETY.heavy],
            mistakes: ['Screwing all round before checking square.'],
          },
        ),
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
        guide: guide(
          'The face frame hides the plywood edges and makes the front look like solid furniture. It is built flat on the bench as a separate frame.',
          {
            markingOut: [
              `Cut the two stiles to the full height, ${H} mm (floor to top), ${sw} mm wide.`,
              `Cut the rails to ${railLen} mm${frameMT ? ` between the shoulders, plus a ${tl} mm tenon each end (${railLen + 2 * tl} mm overall)` : ''}. The top rail is ${rw} mm wide; the bottom rail is ${bottomRailW} mm wide so it covers ${P > 0 ? 'the platform and ' : ''}the bottom.`,
            ],
          },
          fg.cut,
          fg.assemble,
        ),
      },
      {
        title: 'Attach the face frame', adds: [], joints: attachJ,
        dimensions: [{ from: [x0, 0, F], to: [x0, 0, back], label: `${D + t} carcass depth with frame` }],
        tools: ['Wood glue', 'Pin nailer', 'Clamps'],
        tip: 'Line the stiles up flush with the outside faces of the sides; the bottom rail runs down to the floor in front of the platform.',
        camera: 'iso',
        guide: guide(
          'Glued on, the frame and carcass act as one, so the front cannot bow.',
          {
            how: [
              'Lay the carcass on its back (get help: it is big). Spread a thin line of glue along the front edges of the sides.',
              `Set the frame on with the outside edges of the stiles flush with the outside faces of the sides; the ${sw} mm stiles overhang the inside by ${sw - t} mm.`,
              'Clamp, check both sides are flush, then pin through the stiles about every 200 mm and leave the clamps on until the glue sets.',
            ],
            checks: ['Run your fingers down each outside corner: frame and side should be flush. Plane or sand off any small step once dry.'],
            safety: [SAFETY.nailer, SAFETY.heavy],
            mistakes: ['Lining up one side and letting the other overhang. Centre the frame and check both sides before pinning.'],
          },
        ),
      },
    );
    if (adjustable.length || lipIds.length) {
      steps.push({
        title: lipIds.length ? 'Lip and fit the shelves' : 'Fit the shelves', adds: [...adjustable, ...lipIds], joints: [...lipJ, ...pinJ],
        dimensions: [{ from: [x0 + t, shelfY(0), z0], to: [x0 + W - t, shelfY(0), z0], label: `${adjLen} shelf length` }],
        tools: [...(lipIds.length ? ['Wood glue', 'Pin nailer', 'Block plane'] : []), ...(adjustable.length ? ['Shelf pins'] : [])],
        tip: `${lipIds.length ? `Glue the ${lip} mm lipping to each shelf front and plane it flush. ` : ''}${adjustable.length ? `Adjustable shelves are ${shelfClearance} mm shorter than the inside width so they drop in easily.` : ''}`.trim(),
        camera: 'front',
        guide: guide(
          `${lipIds.length ? 'A solid-wood lipping hides the plywood edge and stiffens the shelf so it sags less under books. ' : ''}${adjustable.length ? 'Adjustable shelves sit on pins so you can move them later.' : ''}`.trim(),
          {
            markingOut: [
              ...(adjustable.length ? [`Cut the adjustable shelves to ${adjLen} × ${shelfDepth} mm: ${shelfClearance} mm shorter than the inside width so they lift in and out.`] : []),
              ...(lipIds.length ? [`Cut a ${sh} × ${lip} mm lipping for each shelf, a few millimetres over length.`] : []),
            ],
            how: [
              ...(lipIds.length ? [
                'Glue the lipping to the front edge of each shelf and pin it every 200 mm, or tape it tight with masking tape while it dries.',
                'Once dry, trim the ends flush with a fine saw and plane or sand the lipping flush with the shelf faces.',
              ] : []),
              ...(adjustable.length ? ['Push four shelf pins into the same row of holes on both sides, tilt each shelf in and lower it onto the pins.'] : []),
            ],
            checks: [CHECK.level, ...(lipIds.length ? ['Run your fingers over the lipping: no step between it and the shelf.'] : [])],
            safety: lipIds.length ? [SAFETY.nailer] : [],
            mistakes: [
              ...(adjustable.length ? ['Cutting shelves to the exact inside width: they jam. Keep the clearance.'] : []),
              ...(lipIds.length ? ['Planing the lipping before the glue is dry: it can move. Wait overnight.'] : []),
            ],
          },
        ),
      });
    }
    if (trimIds.length) {
      steps.push({
        title: skH > 0 && ft > 0 ? 'Fit the skirting and facia' : skH > 0 ? 'Fit the skirting' : 'Fit the facia', adds: trimIds, joints: trimJ,
        dimensions: skH > 0 ? [{ from: [0, skH, F - sk], to: [W + 2 * sk, skH, F - sk], label: `${W + 2 * sk} skirting length` }] : [],
        tools: ['Mitre saw', 'Pin nailer', 'Wood glue', 'Scribing block'],
        tip: skH > 0 ? 'Match the skirting to the room. The front board runs past the sides to cover the ends of the returns; scribe the returns to the wall.' : 'Pin the facia along the top rail, flush with the top.',
        camera: 'iso',
        guide: guide(
          'Trim makes the bookcase look built in. Skirting matching the room hides any gap at the floor, and the facia finishes the top edge.',
          {
            markingOut: [
              ...(skH > 0 ? [
                `Cut the front skirting to ${W + 2 * sk} mm so it runs past both sides and covers the ends of the side pieces (the returns).`,
                `Cut each return a little over ${z0 + D - F} mm long, then hold it in place and scribe the back end to the wall: run a pencil on a small block along the wall so the line copies its bumps.`,
              ] : []),
              ...(ft > 0 ? [`Cut the top facia to ${W} mm, ${faciaWidth} mm wide.`] : []),
            ],
            how: [
              ...(skH > 0 ? [
                'Plane or saw each return to its scribed line so it fits tight to the wall.',
                'Glue and pin the front skirting to the bottom rail, then the returns to the sides.',
              ] : []),
              ...(ft > 0 ? ['Glue and pin the facia along the top rail, its top edge flush with the top of the bookcase.'] : []),
            ],
            checks: ['Trim should sit tight with no gaps at the floor, wall or corners.'],
            safety: [SAFETY.nailer, SAFETY.saw],
            mistakes: ['Cutting the returns to the exact measurement: walls are rarely straight. Cut long and scribe.'],
          },
        ),
      });
    }

    return {
      templateId: this.id,
      overall: { width: W + 2 * x0, height: H, depth: z0 + D },
      parts,
      joints,
      steps: finishSteps(this.id, steps),
      beforeYouStart: beforeYouStart([
        'Sheet edges chip when sawn. Put masking tape over the cut line and score it with a knife first.',
        'A tall bookcase can tip. Once it is in place, fix it to the wall through the back or top rail with a wall plug and screw.',
      ]),
    };
  }
}
