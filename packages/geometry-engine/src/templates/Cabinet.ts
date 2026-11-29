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
import { buttJoin, dowelSize, joinSelect, joinWording, pickJoin, pocketScrewLength, throughScrewSize } from '../joinery';
import type { Feature, JoinMethod } from '@carpenters-mate/shared-types';

/** Sheet carcasses can't take a mortise and tenon. */
const CARCASS_JOINS: JoinMethod[] = ['dowel', 'pocket-screw', 'screw'];
const FRAME_JOINS: JoinMethod[] = ['pocket-screw', 'dowel', 'mortise-tenon', 'screw'];

/**
 * Face-frame base cabinet.
 *
 * Layout (x right, y up, z back; origin bottom-left-front):
 *  - Face frame (stiles full height, rails between them) sits in front, z ∈ [0, t].
 *  - Doors are inset in the face-frame opening, flush with the frame.
 *  - Carcass sits behind the frame, z ∈ [t, t + D], raised on the kick height.
 *    Top and bottom fit between the sides; the back fits between the sides
 *    behind the top and bottom.
 *  - Carcass corners (top/bottom to sides) and face-frame corners (rails to
 *    stiles) each use the chosen join; only a mortise-and-tenon face frame
 *    changes a cut length (rails gain a tenon at each end).
 *
 * The cut list is derived from the 3D model so the two can never disagree.
 */
export class Cabinet implements Template {
  readonly id = 'cabinet';
  readonly name = 'Face-Frame Cabinet';
  readonly description = 'Kitchen cabinet with doors and adjustable shelves';
  readonly inputs: TemplateInput[] = [
    { key: 'H', label: 'Height', unit: 'mm', default: 720, min: 300, max: 2400 },
    { key: 'W', label: 'Width', unit: 'mm', default: 600, min: 250, max: 1500 },
    { key: 'D', label: 'Depth', unit: 'mm', default: 580, min: 150, max: 900 },
    { key: 'timberThickness', label: 'Side Thickness', unit: 'mm', default: 18, min: 12, max: 30 },
    { key: 'shelfCount', label: 'Shelves', unit: 'qty', default: 2, min: 0, max: 10 },
    // ── Advanced ──
    { key: 'stileWidth', label: 'Face Frame Stile Width', unit: 'mm', default: 50, min: 25, max: 120, advanced: true },
    { key: 'railWidth', label: 'Face Frame Rail Width', unit: 'mm', default: 50, min: 25, max: 150, advanced: true },
    { key: 'kickHeight', label: 'Kick Height', unit: 'mm', default: 100, min: 0, max: 200, advanced: true, hint: 'Plinth recess under the carcass; 0 = none' },
    { key: 'backThickness', label: 'Back Thickness', unit: 'mm', default: 6, min: 3, max: 18, advanced: true },
    { key: 'shelfThickness', label: 'Shelf Thickness', unit: 'mm', default: 18, min: 12, max: 40, advanced: true },
    { key: 'topBottomThickness', label: 'Top / Bottom Thickness', unit: 'mm', default: 18, min: 12, max: 40, advanced: true },
    { key: 'doorGap', label: 'Door Gap', unit: 'mm', default: 2, min: 1, max: 6, advanced: true, hint: 'All round each door and between a pair' },
    { key: 'shelfClearance', label: 'Shelf Clearance', unit: 'mm', default: 2, min: 0, max: 6, advanced: true, hint: 'Total side-to-side play' },
  ];
  readonly selects = [
    {
      key: 'doors',
      label: 'Doors',
      options: [
        { value: 'double', label: 'Double' },
        { value: 'single', label: 'Single' },
        { value: 'none', label: 'None (open)' },
      ],
      default: 'double',
    },
    joinSelect('carcassJoints', 'Carcass Joints', CARCASS_JOINS, 'dowel'),
    joinSelect('frameJoints', 'Face Frame Joints', FRAME_JOINS, 'pocket-screw'),
  ];
  readonly defaults = {
    topBottomThickness: 18, backThickness: 6, shelfThickness: 18,
    stileWidth: 50, railWidth: 50, doorGap: 2, kickHeight: 100,
    /** Side-to-side play for adjustable shelves (total, mm). */
    shelfClearance: 2,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const model = this.model(inputs, selects);
    return { templateId: this.id, inputs, selects, defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) }, cutList: cutListFromModel(model) };
  }

  model(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const v = resolveInputs(this.inputs, inputs);
    const { H, W, D, timberThickness: t } = v;
    const {
      topBottomThickness: tb, backThickness: bk, shelfThickness: sh,
      stileWidth: sw, railWidth: rw, doorGap: g, kickHeight: k, shelfClearance,
    } = { ...this.defaults, ...v };
    const doors = selects?.doors || 'double';
    const shelves = Math.round(v.shelfCount);
    const carcassJoin = pickJoin(selects?.carcassJoints, CARCASS_JOINS, 'dowel') as Exclude<JoinMethod, 'mortise-tenon'>;
    const frameJoin = pickJoin(selects?.frameJoints, FRAME_JOINS, 'pocket-screw');
    const frameMT = frameJoin === 'mortise-tenon';
    const tl = Math.min(30, sw - 10); // face-frame tenon length
    const fixedWith: Record<JoinMethod, string> = { dowel: 'doweled', 'pocket-screw': 'pocket-screwed', screw: 'screwed', 'mortise-tenon': 'mortise and tenoned' };
    if (W - 2 * sw < 100) throw new InputError('stileWidth', `Face frame stiles (2 × ${sw} mm) leave less than 100 mm of opening in a ${W} mm cabinet`);
    if (H - k - rw - rw < 150) throw new InputError('kickHeight', `Kick (${k} mm) and rails (2 × ${rw} mm) leave less than 150 mm of opening in a ${H} mm cabinet`);
    if (sw < t) throw new InputError('stileWidth', `Face frame stiles (${sw} mm) must be at least as wide as the sides are thick (${t} mm)`);
    if (bk >= D / 2) throw new InputError('backThickness', `Back (${bk} mm) is too thick for a ${D} mm deep cabinet`);
    const shelfSpace = H - k - 2 * tb;
    if (shelves * (sh + 40) > shelfSpace) throw new InputError('shelfCount', `${shelves} shelves of ${sh} mm don't fit in ${Math.round(shelfSpace)} mm of inside height`);

    const z0 = t; // carcass front face (behind the face frame)
    const carcassH = H - k;
    const innerW = W - 2 * t;
    const E = Math.max(W, H) * 0.45; // explode distance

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
    };

    // ── Carcass ────────────────────────────────────────────────────────────
    const side = { partSpecId: 'cab-side', specName: 'Side Panels', category: 'sheet' as const, material: 'plywood', length: carcassH, width: D, thickness: t, group: 'carcass', notes: 'Full height, drill shelf-pin holes' };
    add({ ...side, id: 'cab-side-l', name: 'Left side', explode: [-E, 0, 0] }, [0, k, z0], 'YZX');
    add({ ...side, id: 'cab-side-r', name: 'Right side', explode: [E, 0, 0] }, [W - t, k, z0], 'YZX');

    const tbDepth = D - bk;
    add({ id: 'cab-bottom', partSpecId: 'cab-bottom', name: 'Bottom', category: 'sheet', material: 'plywood', length: innerW, width: tbDepth, thickness: tb, group: 'carcass', explode: [0, -E * 0.5, 0], notes: `Between sides, ${fixedWith[carcassJoin]}` }, [t, k, z0], 'XZY');
    add({ id: 'cab-top', partSpecId: 'cab-top', name: 'Top', category: 'sheet', material: 'plywood', length: innerW, width: tbDepth, thickness: tb, group: 'carcass', explode: [0, E, 0], notes: `Between sides, ${fixedWith[carcassJoin]}` }, [t, H - tb, z0], 'XZY');
    add({ id: 'cab-back', partSpecId: 'cab-back', name: 'Back panel', category: 'sheet', material: 'mdf', length: carcassH, width: innerW, thickness: bk, group: 'back', explode: [0, 0, E], notes: 'Between sides, screwed to top and bottom' }, [t, k, z0 + tbDepth], 'YXZ');

    // ── Shelves ────────────────────────────────────────────────────────────
    const shelfLen = innerW - shelfClearance;
    const innerBottom = k + tb;
    const innerHeight = carcassH - 2 * tb;
    const shelfIds: string[] = [];
    for (let i = 0; i < shelves; i++) {
      const id = `cab-shelf-${i + 1}`;
      shelfIds.push(id);
      const y = innerBottom + ((i + 1) * innerHeight) / (shelves + 1) - sh / 2;
      add({ id, partSpecId: id, name: `Shelf ${i + 1}`, category: 'sheet', material: 'plywood', length: shelfLen, width: tbDepth, thickness: sh, group: 'shelves', explode: [0, 0, -E * 0.9], notes: 'Adjustable, on shelf pins' }, [t + shelfClearance / 2, y, z0], 'XZY');
    }

    // ── Face frame ─────────────────────────────────────────────────────────
    const stile = { partSpecId: 'cab-stile', specName: 'Face Frame Stiles', category: 'solid' as const, material: 'pine', length: H, width: sw, thickness: t, group: 'face-frame', notes: 'Full height' };
    add({ ...stile, id: 'cab-stile-l', name: 'Left stile', explode: [0, 0, -E * 1.5] }, [0, 0, 0], 'YXZ');
    add({ ...stile, id: 'cab-stile-r', name: 'Right stile', explode: [0, 0, -E * 1.5] }, [W - sw, 0, 0], 'YXZ');
    const railLen = W - 2 * sw;
    const frameNote = frameMT ? `Tenoned into the stiles (+${tl} mm each end)` : `${fixedWith[frameJoin][0].toUpperCase()}${fixedWith[frameJoin].slice(1)} between stiles`;
    add({ id: 'cab-rail-top', partSpecId: 'cab-rail-top', name: 'Top rail', category: 'solid', material: 'pine', length: railLen, width: rw, thickness: t, group: 'face-frame', explode: [0, 0, -E * 1.5], notes: frameNote }, [sw, H - rw, 0], 'XYZ');
    add({ id: 'cab-rail-bottom', partSpecId: 'cab-rail-bottom', name: 'Bottom rail', category: 'solid', material: 'pine', length: railLen, width: rw + k, thickness: t, group: 'face-frame', explode: [0, 0, -E * 1.5], notes: `Combined with kick; ${frameNote[0].toLowerCase()}${frameNote.slice(1)}` }, [sw, 0, 0], 'XYZ');
    const part = (id: string) => parts.find((p) => p.id === id)!;
    if (frameMT) {
      const tenonT = Math.round(t / 3);
      for (const [rid, y0, width] of [['cab-rail-top', H - rw, rw], ['cab-rail-bottom', 0, rw + k]] as const) {
        const tw = Math.round(width * 0.75);
        part(rid).features.push(
          { type: 'tenon', face: 'end-left', dims: { length: tl, width: tw, depth: tenonT } },
          { type: 'tenon', face: 'end-right', dims: { length: tl, width: tw, depth: tenonT } },
        );
        // stiles run bottom to top (local -X is the floor)
        const mortise = (face: Feature['face']): Feature => ({ type: 'mortise', face, dims: { length: tw, width: tenonT, depth: tl }, offset: y0 + (width - tw) / 2 });
        part('cab-stile-l').features.push(mortise('edge-bottom'));
        part('cab-stile-r').features.push(mortise('edge-top'));
      }
    }

    // ── Doors (inset in the face-frame opening) ────────────────────────────
    const openingBottom = k + rw;
    const doorH = H - rw - openingBottom - 2 * g;
    const doorIds: string[] = [];
    if (doors === 'single') {
      doorIds.push('cab-door');
      add({ id: 'cab-door', partSpecId: 'cab-door', name: 'Door', category: 'sheet', material: 'mdf', length: doorH, width: railLen - 2 * g, thickness: t, group: 'doors', explode: [0, 0, -E * 2.3], notes: 'Inset, hinges pre-bored' }, [sw + g, openingBottom + g, 0], 'YXZ');
    } else if (doors === 'double') {
      const doorW = (railLen - 3 * g) / 2;
      doorIds.push('cab-door-l', 'cab-door-r');
      add({ id: 'cab-door-l', partSpecId: 'cab-door-l', name: 'Door (Left)', category: 'sheet', material: 'mdf', length: doorH, width: doorW, thickness: t, group: 'doors', explode: [-E * 0.25, 0, -E * 2.3], notes: 'Inset, hinges pre-bored' }, [sw + g, openingBottom + g, 0], 'YXZ');
      add({ id: 'cab-door-r', partSpecId: 'cab-door-r', name: 'Door (Right)', category: 'sheet', material: 'mdf', length: doorH, width: doorW, thickness: t, group: 'doors', explode: [E * 0.25, 0, -E * 2.3], notes: 'Inset, hinges pre-bored' }, [sw + 2 * g + doorW, openingBottom + g, 0], 'YXZ');
    }

    // ── Joints ─────────────────────────────────────────────────────────────
    // carcass corners: pocket holes go underneath the bottom and on top of the top, where they are hidden
    const carcassFix: Record<'bottom' | 'top', string[]> = { bottom: [], top: [] };
    const carcassJ: Joint[] = [];
    for (const [panel, hidden] of [['bottom', -1], ['top', 1]] as const) {
      for (const side of ['l', 'r'] as const) {
        const { joint, fixings } = buttJoin(carcassJoin, { id: `j-${panel}-${side}`, rail: part(`cab-${panel}`), post: part(`cab-side-${side}`), end: side === 'l' ? 'left' : 'right', hidden });
        carcassJ.push(joint);
        parts.push(...fixings);
        carcassFix[panel].push(...fixings.map((f) => f.id));
      }
    }
    // face-frame corners: pocket holes on the back face, against the carcass
    const frameFix: string[] = [];
    const frameJ: Joint[] = [];
    for (const [rail, tag, width] of [['cab-rail-top', 'top', rw], ['cab-rail-bottom', 'bot', rw + k]] as const) {
      for (const side of ['l', 'r'] as const) {
        const id = `j-ff-${tag}-${side}`;
        const stileId = `cab-stile-${side}`;
        if (frameMT) {
          frameJ.push({ id, type: 'mortise-tenon', parts: [rail, stileId], dims: { tenonLength: tl, tenonWidth: Math.round(width * 0.75), tenonThickness: Math.round(t / 3) } });
          continue;
        }
        const { joint, fixings } = buttJoin(frameJoin as Exclude<JoinMethod, 'mortise-tenon'>, { id, rail: part(rail), post: part(stileId), end: side === 'l' ? 'left' : 'right', hidden: 1 });
        frameJ.push(joint);
        parts.push(...fixings);
        frameFix.push(...fixings.map((f) => f.id));
      }
    }
    const joints: Joint[] = [
      ...carcassJ,
      { id: 'j-back-top', type: 'screw', parts: ['cab-back', 'cab-top'], dims: { gauge: 4, length: 16, spacing: 150 } },
      { id: 'j-back-bottom', type: 'screw', parts: ['cab-back', 'cab-bottom'], dims: { gauge: 4, length: 16, spacing: 150 } },
      ...frameJ,
      { id: 'j-ff-side-l', type: 'glue-pin', parts: ['cab-stile-l', 'cab-side-l'], dims: { pinLength: 30, spacing: 200 } },
      { id: 'j-ff-side-r', type: 'glue-pin', parts: ['cab-stile-r', 'cab-side-r'], dims: { pinLength: 30, spacing: 200 } },
      ...shelfIds.map((id): Joint => ({ id: `j-${id}`, type: 'shelf-pin', parts: [id, 'cab-side-l'], dims: { diameter: 5, count: 4 } })),
      ...doorIds.map((id): Joint => ({
        id: `j-${id}`, type: 'hinge',
        parts: [id, id === 'cab-door-r' ? 'cab-stile-r' : 'cab-stile-l'],
        dims: { count: doorH > 900 ? 3 : 2, cupDiameter: 35, cupDepth: 13 },
      })),
    ];

    // ── Build steps ────────────────────────────────────────────────────────
    const back = z0 + D;
    const carcassTools: Record<Exclude<JoinMethod, 'mortise-tenon'>, string[]> = {
      dowel: ['Dowel jig', `${dowelSize(tb, t).diameter}mm drill bit`, 'Wood glue', 'Sash clamps'],
      'pocket-screw': ['Pocket-hole jig', `${pocketScrewLength(tb)}mm pocket screws`, 'Wood glue', 'Sash clamps'],
      screw: ['Drill/driver', 'Countersink bit', `${throughScrewSize(tb, t).gauge.toFixed(1)}×${throughScrewSize(tb, t).length}mm screws`, 'Wood glue', 'Sash clamps'],
    };
    const carcassHow: Record<Exclude<JoinMethod, 'mortise-tenon'>, string> = {
      dowel: 'Drill the dowel holes with a jig so the edges stay flush.',
      'pocket-screw': 'Drill the pocket holes on the underside of the bottom and the top face of the top, where they will be hidden.',
      screw: 'Screw through the sides into the panel edges; pilot-drill so the board edges do not split.',
    };
    const fw = joinWording(frameJoin, { tenonLength: tl, T: t, postDepth: sw, railWidth: rw });
    const steps: BuildStep[] = [
      {
        n: 1, title: 'Prepare the sides', adds: ['cab-side-l', 'cab-side-r'], joints: [],
        dimensions: [
          { from: [0, k, z0], to: [0, H, z0], label: `${carcassH} side height` },
          { from: [0, k, z0], to: [0, k, back], label: `${D} side depth` },
        ],
        tools: ['Tape measure', 'Square', 'Shelf-pin jig', '5mm drill bit'],
        tip: 'Drill the shelf-pin holes now while the sides are flat on the bench. Mark them as a mirrored pair.',
        camera: 'iso',
      },
      {
        n: 2, title: 'Fix the bottom', adds: ['cab-bottom', ...carcassFix.bottom], joints: ['j-bottom-l', 'j-bottom-r'],
        dimensions: [{ from: [t, k, z0], to: [W - t, k, z0], label: `${innerW} inside width` }],
        tools: carcassTools[carcassJoin],
        tip: `Keep the bottom flush with the front edges of the sides; it stops ${bk}mm short at the back for the back panel. ${carcassHow[carcassJoin]}`,
        camera: 'iso',
      },
      {
        n: 3, title: 'Fix the top', adds: ['cab-top', ...carcassFix.top], joints: ['j-top-l', 'j-top-r'],
        dimensions: [{ from: [0, H, z0], to: [W, H, z0], label: `${W} overall width` }],
        tools: carcassTools[carcassJoin],
        tip: 'Measure both diagonals before the glue grabs; they should match to within 1mm.',
        camera: 'iso',
      },
      {
        n: 4, title: 'Fit the back panel', adds: ['cab-back'], joints: ['j-back-top', 'j-back-bottom'],
        dimensions: [{ from: [t, k, back], to: [t, H, back], label: `${carcassH} back height` }],
        tools: ['Drill/driver', '4×16mm screws'],
        tip: 'The back squares the carcass. Fix one corner, check the diagonals, then screw the rest.',
        camera: 'back',
      },
      {
        n: 5, title: 'Build the face frame', adds: ['cab-stile-l', 'cab-stile-r', 'cab-rail-top', 'cab-rail-bottom', ...frameFix],
        joints: ['j-ff-top-l', 'j-ff-top-r', 'j-ff-bot-l', 'j-ff-bot-r'],
        dimensions: [
          { from: [sw, openingBottom, 0], to: [W - sw, openingBottom, 0], label: `${railLen} opening width${frameMT ? ` (rails ${railLen + 2 * tl} with tenons)` : ''}` },
          { from: [sw, openingBottom, 0], to: [sw, H - rw, 0], label: `${H - rw - openingBottom} opening height` },
        ],
        tools: [...new Set([...fw.cutTools, ...fw.assembleTools])],
        tip: frameJoin === 'pocket-screw' ? 'Drill the pocket holes on the back face of the rails so they are hidden.' : `${fw.cutTip} ${fw.assembleTip}`,
        camera: 'front',
      },
      {
        n: 6, title: 'Attach the face frame', adds: [], joints: ['j-ff-side-l', 'j-ff-side-r'],
        dimensions: [{ from: [0, 0, 0], to: [0, 0, back], label: `${D + t} overall depth` }],
        tools: ['Wood glue', 'Pin nailer', 'Clamps'],
        tip: 'Line the stiles up flush with the outside faces of the sides.',
        camera: 'iso',
      },
    ];
    let n = 7;
    if (shelfIds.length) {
      steps.push({
        n: n++, title: 'Fit the shelves', adds: shelfIds, joints: shelfIds.map((id) => `j-${id}`),
        dimensions: [{ from: [t, innerBottom, z0], to: [W - t, innerBottom, z0], label: `${shelfLen} shelf length` }],
        tools: ['Shelf pins'],
        tip: `Shelves are ${shelfClearance}mm shorter than the inside width so they drop in easily.`,
        camera: 'front',
      });
    }
    if (doorIds.length) {
      steps.push({
        n: n++, title: 'Hang the doors', adds: doorIds, joints: doorIds.map((id) => `j-${id}`),
        dimensions: [{ from: [sw + g, openingBottom + g, 0], to: [sw + g, openingBottom + g + doorH, 0], label: `${doorH} door height` }],
        tools: ['35mm Forstner bit', 'Hinge jig', 'Screwdriver'],
        tip: `Shim with ${g}mm spacers all round, then adjust the hinges for an even gap.`,
        camera: 'front',
      });
    }

    return {
      templateId: this.id,
      overall: { width: W, height: H, depth: D + t },
      parts,
      joints,
      steps,
    };
  }
}
