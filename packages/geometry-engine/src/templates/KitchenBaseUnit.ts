import { Template } from '../Template';
import { kitchenBaseAnnotations } from '../modelAnnotations';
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
import { beforeYouStart, carcassJoinGuide, CHECK, finishSteps, guide, SAFETY } from '../guidance';
import { buttJoin, dowelSize, featureAt, joinSelect, pickJoin, pocketScrewLength, throughScrewSize } from '../joinery';
import type { ButtMethod } from '../joinery';
import type { JoinMethod } from '@carpenters-mate/shared-types';

/** Sheet carcasses can't take a mortise and tenon. */
const CARCASS_JOINS: JoinMethod[] = ['dowel', 'pocket-screw', 'screw'];

/** Side-mounted ball-bearing runners come in 50 mm steps. */
const RUNNER_LENGTHS = [250, 300, 350, 400, 450, 500, 550];

/** Fronts are 5 mm shorter than the carcass: 2 mm clear of the legs' line, 3 mm under the worktop (a 720 carcass takes 715 doors). */
const FRONT_BOTTOM_GAP = 2;
const FRONT_TOP_GAP = 3;

/** A typical UK laminate or solid worktop, for the finished-height dimension. */
const WORKTOP = 38;

export type KitchenUnitType = 'door' | 'drawerline' | 'drawers' | 'sink';

/**
 * UK-style frameless kitchen base unit.
 *
 * Layout (x right, y up, z towards the back; origin bottom-left-front, at
 * floor level in front of the doors):
 *  - Fronts (doors, drawer fronts) are full overlay, z ∈ [0, frontThickness],
 *    hung on 35 mm concealed hinges; a 600 unit takes a 597 door.
 *  - Carcass behind them, raised on adjustable plinth legs: full-height sides,
 *    a bottom between them and two flat top rails (front and back) instead of
 *    a full top, since the worktop covers it. The back fits between the sides
 *    behind the bottom and rails.
 *  - A sink unit has no back panel (room for pipes and the waste) and its
 *    back rail stands on edge at the back so the carcass stays square.
 *  - Drawers are plywood boxes on side-mounted ball-bearing runners.
 *  - The plinth clips to the front legs, set back under the doors.
 *
 * The cut list is derived from the 3D model so the two can never disagree.
 */
export class KitchenBaseUnit implements Template {
  readonly id = 'kitchen-base';
  readonly name = 'Kitchen Base Unit';
  readonly description = 'UK standard 720 mm carcass on legs: door, drawer-line, drawer and sink units';
  readonly inputs: TemplateInput[] = [
    { key: 'W', label: 'Width', unit: 'mm', default: 600, min: 300, max: 1200, hint: 'UK standard widths: 300, 400, 450, 500, 600, 800 and 1000 mm' },
    { key: 'H', label: 'Carcass Height', unit: 'mm', default: 720, min: 500, max: 900, hint: 'UK standard is 720 mm; on 150 mm legs with a 38 mm worktop the top is at 908 mm' },
    { key: 'D', label: 'Carcass Depth', unit: 'mm', default: 560, min: 300, max: 650, hint: '560 mm suits a 600 mm worktop' },
    { key: 'timberThickness', label: 'Board Thickness', unit: 'mm', default: 18, min: 12, max: 25 },
    { key: 'legHeight', label: 'Leg Height', unit: 'mm', default: 150, min: 100, max: 200, hint: 'Adjustable plinth legs; also the plinth height' },
    { key: 'shelfCount', label: 'Shelves', unit: 'qty', default: 1, min: 0, max: 3, hint: 'Behind the doors; sink and drawer units have none' },
    // ── Advanced ──
    { key: 'railWidth', label: 'Top Rail Width', unit: 'mm', default: 100, min: 50, max: 150, advanced: true, hint: 'Front and back rails the worktop is fixed through' },
    { key: 'backThickness', label: 'Back Thickness', unit: 'mm', default: 6, min: 3, max: 18, advanced: true },
    { key: 'frontThickness', label: 'Door / Drawer Front Thickness', unit: 'mm', default: 18, min: 15, max: 25, advanced: true },
    { key: 'frontGap', label: 'Front Gap', unit: 'mm', default: 3, min: 2, max: 5, advanced: true, hint: 'Between neighbouring fronts; half of it each side of the unit' },
    { key: 'drawerLineHeight', label: 'Top Drawer Front Height', unit: 'mm', default: 140, min: 100, max: 250, advanced: true },
    { key: 'drawerThickness', label: 'Drawer Box Thickness', unit: 'mm', default: 15, min: 12, max: 18, advanced: true },
    { key: 'drawerBottomThickness', label: 'Drawer Bottom Thickness', unit: 'mm', default: 6, min: 4, max: 12, advanced: true },
    { key: 'runnerClearance', label: 'Runner Clearance', unit: 'mm', default: 13, min: 10, max: 20, advanced: true, hint: 'Each side of a drawer box, for its runner (12.7 mm ball-bearing runners)' },
    { key: 'plinthSetback', label: 'Plinth Setback', unit: 'mm', default: 50, min: 20, max: 100, advanced: true, hint: 'From the face of the doors to the face of the plinth' },
    { key: 'plinthThickness', label: 'Plinth Thickness', unit: 'mm', default: 18, min: 12, max: 25, advanced: true },
    { key: 'shelfClearance', label: 'Shelf Clearance', unit: 'mm', default: 2, min: 0, max: 6, advanced: true, hint: 'Total side-to-side play' },
  ];
  readonly selects = [
    {
      key: 'unitType',
      label: 'Unit',
      options: [
        { value: 'door', label: 'Door unit' },
        { value: 'drawerline', label: 'Drawer over door' },
        { value: 'drawers', label: '3-drawer pan unit' },
        { value: 'sink', label: 'Sink unit' },
      ],
      default: 'door',
    },
    {
      key: 'doors',
      label: 'Doors',
      options: [
        { value: 'auto', label: 'Standard for width' },
        { value: 'single', label: 'Single' },
        { value: 'double', label: 'Pair' },
      ],
      default: 'auto',
    },
    {
      key: 'plinth',
      label: 'Plinth',
      options: [
        { value: 'yes', label: 'Include plinth' },
        { value: 'no', label: 'No plinth (part of a run)' },
      ],
      default: 'yes',
    },
    joinSelect('carcassJoints', 'Carcass Joints', CARCASS_JOINS, 'dowel'),
  ];
  readonly defaults = {
    railWidth: 100, backThickness: 6, frontThickness: 18, frontGap: 3, drawerLineHeight: 140,
    drawerThickness: 15, drawerBottomThickness: 6, runnerClearance: 13, plinthSetback: 50,
    plinthThickness: 18, shelfClearance: 2,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const model = this.model(inputs, selects);
    return { templateId: this.id, inputs, selects, defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) }, cutList: cutListFromModel(model) };
  }

  model(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const m = this.buildModel(inputs, selects);
    return { ...m, annotations: kitchenBaseAnnotations(m) };
  }

  private buildModel(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const v = resolveInputs(this.inputs, inputs);
    const { W, H, D, timberThickness: t, legHeight: L } = v;
    const {
      railWidth: rw, backThickness: bk, frontThickness: ft, frontGap: g, drawerLineHeight: dl,
      drawerThickness: dt, drawerBottomThickness: db, runnerClearance: rc, plinthSetback: ps,
      plinthThickness: pt, shelfClearance,
    } = { ...this.defaults, ...v };
    const type: KitchenUnitType = (['door', 'drawerline', 'drawers', 'sink'] as const).find((x) => x === selects?.unitType) ?? 'door';
    const sink = type === 'sink';
    const doorChoice = ['single', 'double'].includes(selects?.doors) ? selects.doors : W > 600 ? 'double' : 'single';
    const plinth = selects?.plinth !== 'no';
    const join = pickJoin(selects?.carcassJoints, CARCASS_JOINS, 'dowel') as ButtMethod;
    const shelves = type === 'door' || type === 'drawerline' ? Math.round(v.shelfCount) : 0;
    const fixedWith: Record<ButtMethod, string> = { dowel: 'doweled', 'pocket-screw': 'pocket-screwed', screw: 'screwed' };

    const innerW = W - 2 * t;
    const z0 = ft; // carcass front, behind the fronts
    const back = z0 + D;
    const top = L + H;
    const FH = H - FRONT_BOTTOM_GAP - FRONT_TOP_GAP; // height the fronts cover
    const fy0 = L + FRONT_BOTTOM_GAP;
    const bottomDepth = sink ? D : D - bk;
    const runner = RUNNER_LENGTHS.filter((r) => r <= D - bk - 10).pop() ?? 0;

    // ── Checks ─────────────────────────────────────────────────────────────
    if (bk >= D / 4) throw new InputError('backThickness', `Back (${bk} mm) is too thick for a ${D} mm deep unit`);
    if (D - bk - 2 * rw < 150) throw new InputError('railWidth', `Top rails (2 × ${rw} mm) leave less than 150 mm open in a ${D} mm deep unit`);
    if (doorChoice === 'double' && type !== 'drawers' && W < 400) throw new InputError('W', `A pair of doors needs a unit at least 400 mm wide (got ${W} mm)`);
    if (ps + pt + 60 > D) throw new InputError('plinthSetback', `Plinth setback (${ps} mm) leaves no room for the legs under a ${D} mm deep unit`);
    if (type === 'drawerline' && FH - dl - g < 250) throw new InputError('drawerLineHeight', `A ${dl} mm drawer front leaves less than 250 mm of door in a ${H} mm carcass`);
    const panFront = (FH - dl - 2 * g) / 2;
    if (type === 'drawers' && panFront < 150) throw new InputError('drawerLineHeight', `A ${dl} mm top drawer leaves pan drawer fronts under 150 mm in a ${H} mm carcass`);
    const hasDrawers = type === 'drawerline' || type === 'drawers';
    if (hasDrawers && !runner) throw new InputError('D', `A ${D} mm deep carcass is too shallow for ${RUNNER_LENGTHS[0]} mm drawer runners`);
    if (hasDrawers && innerW - 2 * rc - 2 * dt < 100) throw new InputError('W', `Drawer boxes need a unit wider than ${W} mm`);

    const E = Math.max(W, H) * 0.45;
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
    const mdf = { category: 'sheet' as const, material: 'mdf' };
    const joints: Joint[] = [];
    const corner = (id: string, rail: string, post: string, end: 'left' | 'right', hidden: 1 | -1) => {
      const { joint, fixings } = buttJoin(join, { id, rail: part(rail), post: part(post), end, hidden });
      joints.push(joint);
      parts.push(...fixings);
      return fixings.map((f) => f.id);
    };

    // ── Carcass ────────────────────────────────────────────────────────────
    const side = { ...ply, partSpecId: 'kb-side', specName: 'Side panels', length: H, width: D, thickness: t, group: 'carcass', notes: shelves ? 'Full height, drill shelf-pin holes' : 'Full height' };
    add({ ...side, id: 'kb-side-l', name: 'Left side', explode: [-E, 0, 0] }, [0, L, z0], 'YZX');
    add({ ...side, id: 'kb-side-r', name: 'Right side', explode: [E, 0, 0] }, [W - t, L, z0], 'YZX');
    add({ ...ply, id: 'kb-bottom', partSpecId: 'kb-bottom', name: 'Bottom', length: innerW, width: bottomDepth, thickness: t, group: 'carcass', explode: [0, -E * 0.4, 0], notes: `Between sides, ${fixedWith[join]}; legs screw underneath` }, [t, L, z0], 'XZY');
    const bottomFix = [...corner('j-bottom-l', 'kb-bottom', 'kb-side-l', 'left', -1), ...corner('j-bottom-r', 'kb-bottom', 'kb-side-r', 'right', -1)];

    const rail = { ...ply, partSpecId: 'kb-rail', specName: 'Top rails', length: innerW, width: rw, thickness: t, group: 'carcass', explode: [0, E * 0.6, 0] as Vec3, notes: `Between sides, ${fixedWith[join]}; worktop screws up through it` };
    add({ ...rail, id: 'kb-rail-front', name: 'Front top rail' }, [t, top - t, z0], 'XZY');
    if (sink) {
      add({ ...rail, partSpecId: 'kb-rail-back-upright', specName: 'Rear rail (on edge)', id: 'kb-rail-back', name: 'Rear rail', notes: `On edge at the back, ${fixedWith[join]}; fixes the unit to the wall`, explode: [0, E * 0.6, E * 0.4] }, [t, top - rw, back - t], 'XYZ');
    } else {
      add({ ...rail, id: 'kb-rail-back', name: 'Back top rail' }, [t, top - t, back - bk - rw], 'XZY');
    }
    const railFix = [
      ...corner('j-rail-front-l', 'kb-rail-front', 'kb-side-l', 'left', 1),
      ...corner('j-rail-front-r', 'kb-rail-front', 'kb-side-r', 'right', 1),
      ...corner('j-rail-back-l', 'kb-rail-back', 'kb-side-l', 'left', 1),
      ...corner('j-rail-back-r', 'kb-rail-back', 'kb-side-r', 'right', 1),
    ];

    if (!sink) {
      add({ ...mdf, id: 'kb-back', partSpecId: 'kb-back', name: 'Back panel', length: H, width: innerW, thickness: bk, group: 'back', explode: [0, 0, E], notes: 'Between sides, screwed to the bottom and back rail' }, [t, L, back - bk], 'YXZ');
      joints.push(
        { id: 'j-back-bottom', type: 'screw', parts: ['kb-back', 'kb-bottom'], dims: { gauge: 4, length: 16, spacing: 150 } },
        { id: 'j-back-rail', type: 'screw', parts: ['kb-back', 'kb-rail-back'], dims: { gauge: 4, length: 16, spacing: 150 } },
      );
    }

    // ── Legs and plinth ────────────────────────────────────────────────────
    const legSize = 40;
    const legZ = [ps + pt + 12, back - 60 - legSize];
    const legX = [30, ...(W >= 800 ? [(W - legSize) / 2] : []), W - 30 - legSize];
    const legIds: string[] = [];
    legZ.forEach((z, zi) => legX.forEach((x) => {
      const id = `kb-leg-${legIds.length + 1}`;
      legIds.push(id);
      add({
        id, partSpecId: `leg-${L}`, specName: `Adjustable plinth legs ${L} mm`, name: `${zi === 0 ? 'Front' : 'Back'} leg ${legIds.length}`,
        category: 'hardware', material: 'plastic', length: L, width: legSize, thickness: legSize, group: 'legs',
        explode: [0, -E * 0.8, 0], notes: 'Screw-on base unit leg, ±20 mm adjustment',
      }, [x, 0, z], 'YXZ');
      joints.push({ id: `j-${id}`, type: 'screw', parts: [id, 'kb-bottom'], dims: { count: 4, gauge: 4, length: 16 } });
    }));
    const frontLegs = legIds.slice(0, legX.length);

    // ── Fronts ─────────────────────────────────────────────────────────────
    type Band = { kind: 'drawer' | 'door'; y: number; h: number };
    const bands: Band[] = [];
    if (type === 'drawerline') {
      bands.push({ kind: 'door', y: fy0, h: FH - dl - g }, { kind: 'drawer', y: fy0 + FH - dl, h: dl });
    } else if (type === 'drawers') {
      bands.push(
        { kind: 'drawer', y: fy0, h: panFront },
        { kind: 'drawer', y: fy0 + panFront + g, h: panFront },
        { kind: 'drawer', y: fy0 + FH - dl, h: dl },
      );
    } else {
      bands.push({ kind: 'door', y: fy0, h: FH });
    }

    // drawers, bottom to top
    const boxW = innerW - 2 * rc;
    const drawerIds: { box: string[]; front: string; runners: string[]; fix: string[]; joints: string[] }[] = [];
    bands.filter((b) => b.kind === 'drawer').forEach((b, i) => {
      const n = i + 1;
      const tag = `kb-drawer-${n}`;
      const name = type === 'drawers' ? (n === 3 ? 'Top drawer' : n === 2 ? 'Middle pan drawer' : 'Bottom pan drawer') : 'Drawer';
      const deep = b.h > dl + 1;
      const yb = Math.max(b.y + 15, L + t + 3);
      const boxH = Math.floor((b.h - 50) / 5) * 5;
      const sideH = boxH - db;
      const x0 = t + rc;
      const specTag = deep ? 'pan' : 'top';
      const dx = { explode: [0, 0, -E * 1.4] as Vec3, group: 'drawers' };
      const box = [
        add({ ...ply, ...dx, id: `${tag}-side-l`, partSpecId: `kb-drawer-${specTag}-side`, specName: `${deep ? 'Pan drawer' : 'Drawer'} box sides`, name: `${name} left side`, length: runner, width: sideH, thickness: dt }, [x0, yb + db, z0], 'ZYX'),
        add({ ...ply, ...dx, id: `${tag}-side-r`, partSpecId: `kb-drawer-${specTag}-side`, specName: `${deep ? 'Pan drawer' : 'Drawer'} box sides`, name: `${name} right side`, length: runner, width: sideH, thickness: dt }, [W - t - rc - dt, yb + db, z0], 'ZYX'),
        add({ ...ply, ...dx, id: `${tag}-front`, partSpecId: `kb-drawer-${specTag}-end`, specName: `${deep ? 'Pan drawer' : 'Drawer'} box front and back`, name: `${name} box front`, length: boxW - 2 * dt, width: sideH, thickness: dt, notes: 'Between the box sides' }, [x0 + dt, yb + db, z0], 'XYZ'),
        add({ ...ply, ...dx, id: `${tag}-back`, partSpecId: `kb-drawer-${specTag}-end`, specName: `${deep ? 'Pan drawer' : 'Drawer'} box front and back`, name: `${name} box back`, length: boxW - 2 * dt, width: sideH, thickness: dt, notes: 'Between the box sides' }, [x0 + dt, yb + db, z0 + runner - dt], 'XYZ'),
        add({ ...ply, ...dx, id: `${tag}-bottom`, partSpecId: `kb-drawer-${specTag}-bottom`, specName: `${deep ? 'Pan drawer' : 'Drawer'} bottoms`, name: `${name} bottom`, length: boxW, width: runner, thickness: db, notes: 'Glued and pinned under the box' }, [x0, yb, z0], 'XZY'),
      ];
      const fix = [
        ...corner(`j-${tag}-front-l`, `${tag}-front`, `${tag}-side-l`, 'left', 1),
        ...corner(`j-${tag}-front-r`, `${tag}-front`, `${tag}-side-r`, 'right', 1),
        ...corner(`j-${tag}-back-l`, `${tag}-back`, `${tag}-side-l`, 'left', -1),
        ...corner(`j-${tag}-back-r`, `${tag}-back`, `${tag}-side-r`, 'right', -1),
      ];
      joints.push({ id: `j-${tag}-bottom`, type: 'glue-pin', parts: [`${tag}-bottom`, `${tag}-front`], dims: { pinLength: 20, spacing: 100 } });
      // runners: one each side, in the clearance between box and carcass
      const ry = yb + db + sideH / 2 - 17.5;
      const runnerPart = { partSpecId: `runner-${runner}`, specName: `Ball-bearing drawer runners ${runner} mm (sold in pairs)`, category: 'hardware' as const, material: 'steel', length: runner, width: 35, thickness: rc, group: 'drawers', explode: [0, 0, -E * 1.4] as Vec3, notes: 'Side-mounted, full extension' };
      const runners = [
        add({ ...runnerPart, id: `${tag}-runner-l`, name: `${name} runner (left)` }, [t, ry, z0], 'ZYX'),
        add({ ...runnerPart, id: `${tag}-runner-r`, name: `${name} runner (right)` }, [W - t - rc, ry, z0], 'ZYX'),
      ];
      joints.push({ id: `j-${tag}-runners`, type: 'runner', parts: [`${tag}-side-l`, 'kb-side-l'], dims: { length: runner, clearance: rc }, fixings: runners });
      const front = add({
        ...mdf, id: `${tag}-face`, partSpecId: deep ? 'kb-pan-front' : 'kb-drawer-front', specName: deep ? 'Pan drawer fronts' : 'Drawer fronts',
        name: `${name} front`, length: W - g, width: b.h, thickness: ft, group: 'fronts', explode: [0, 0, -E * 2.3], notes: 'Full overlay, screwed on from inside the box',
      }, [g / 2, b.y, 0], 'XYZ');
      joints.push({ id: `j-${tag}-face`, type: 'screw', parts: [front, `${tag}-front`], dims: { count: 4, gauge: 4, length: 25 } });
      drawerIds.push({ box, front, runners, fix, joints: [`j-${tag}-front-l`, `j-${tag}-front-r`, `j-${tag}-back-l`, `j-${tag}-back-r`, `j-${tag}-bottom`] });
    });

    // doors, hung on concealed hinges with the cup in the back face
    const doorBand = bands.find((b) => b.kind === 'door');
    const doorIds: string[] = [];
    const hingeIds: string[] = [];
    const doorJ: string[] = [];
    let doorW = 0;
    if (doorBand) {
      const pair = doorChoice === 'double';
      doorW = pair ? (W - 2 * g) / 2 : W - g;
      const leaves: [string, string, number, 'l' | 'r'][] = pair
        ? [['kb-door-l', 'Door (left)', g / 2, 'l'], ['kb-door-r', 'Door (right)', g / 2 + doorW + g, 'r']]
        : [['kb-door', 'Door', g / 2, 'l']];
      const count = doorBand.h > 900 ? 3 : 2;
      for (const [id, name, x, hand] of leaves) {
        doorIds.push(add({
          ...mdf, id, partSpecId: 'kb-door', specName: pair ? 'Doors' : 'Door', name, length: doorBand.h, width: doorW, thickness: ft,
          group: 'fronts', explode: [hand === 'l' ? -E * 0.2 : E * 0.2, 0, -E * 2.3], notes: `Full overlay, ${count} hinge cups bored 35 mm`,
        }, [x, doorBand.y, 0], 'YXZ'));
        const cx = hand === 'l' ? x + 22.5 : x + doorW - 22.5;
        const hinges: string[] = [];
        for (let k = 0; k < count; k++) {
          const cy = count === 3 && k === 1 ? doorBand.y + doorBand.h / 2 : k === 0 ? doorBand.y + 100 : doorBand.y + doorBand.h - 100;
          const hid = `${id}-hinge-${k + 1}`;
          hinges.push(add({
            id: hid, partSpecId: 'hinge-35', specName: 'Concealed hinges 35 mm, full overlay (with mounting plates)', name: `${name} hinge ${k + 1}`,
            category: 'hardware', material: 'steel', length: 35, width: 35, thickness: 13, group: 'fronts',
            explode: [hand === 'l' ? -E * 0.2 : E * 0.2, 0, -E * 2.3], notes: '110° soft-close, clip-on mounting plate on the side',
          }, [cx - 17.5, cy - 17.5, ft - 13], 'XYZ'));
          part(id).features.push(featureAt(part(id), 'hole', [cx, cy, ft], [0, 0, 1], { length: 35, width: 35, depth: 13 }, 'Hinge cup, 35 mm'));
        }
        hingeIds.push(...hinges);
        joints.push({ id: `j-${id}`, type: 'hinge', parts: [id, hand === 'l' ? 'kb-side-l' : 'kb-side-r'], dims: { count, cupDiameter: 35, cupDepth: 13 }, fixings: hinges });
        doorJ.push(`j-${id}`);
      }
    }

    // ── Shelves (behind the doors, set back clear of the hinges) ───────────
    const shelfIds: string[] = [];
    const shelfDepth = D - bk - 20;
    if (shelves) {
      const lowest = L + t;
      const highest = type === 'drawerline' ? Math.max(L + t + 3, fy0 + FH - dl + 15) - 10 : top - t;
      const space = highest - lowest;
      if (shelves * (t + 60) > space) throw new InputError('shelfCount', `${shelves} shelves don't fit in ${Math.round(space)} mm behind the door`);
      for (let i = 0; i < shelves; i++) {
        const id = `kb-shelf-${i + 1}`;
        shelfIds.push(id);
        const y = Math.round(lowest + ((i + 1) * space) / (shelves + 1) - t / 2);
        add({ ...ply, id, partSpecId: 'kb-shelf', specName: 'Shelves', name: `Shelf ${i + 1}`, length: innerW - shelfClearance, width: shelfDepth, thickness: t, group: 'shelves', explode: [0, 0, -E * 0.9], notes: 'Adjustable, on shelf pins' }, [t + shelfClearance / 2, y, z0 + 20], 'XZY');
        joints.push({ id: `j-${id}`, type: 'shelf-pin', parts: [id, 'kb-side-l'], dims: { diameter: 5, count: 4 } });
      }
    }

    // ── Plinth ─────────────────────────────────────────────────────────────
    if (plinth) {
      add({ ...mdf, id: 'kb-plinth', partSpecId: 'kb-plinth', name: 'Plinth', length: W, width: L, thickness: pt, group: 'plinth', explode: [0, -E * 0.3, -E * 1.2], notes: 'In a run, cut one plinth to the full run length instead' }, [0, 0, ps], 'XYZ');
      joints.push({ id: 'j-plinth', type: 'clip', parts: ['kb-plinth', frontLegs[0]], dims: { count: frontLegs.length } });
    }

    // ── Build steps ────────────────────────────────────────────────────────
    const joinTools: Record<ButtMethod, string[]> = {
      dowel: ['Dowel jig', `${dowelSize(t, t).diameter}mm drill bit`, 'Wood glue', 'Sash clamps'],
      'pocket-screw': ['Pocket-hole jig', `${pocketScrewLength(t)}mm pocket screws`, 'Wood glue', 'Sash clamps'],
      screw: ['Drill/driver', 'Countersink bit', `${throughScrewSize(t, t).gauge.toFixed(1)}×${throughScrewSize(t, t).length}mm screws`, 'Wood glue', 'Sash clamps'],
    };
    const joinHow: Record<ButtMethod, string> = {
      dowel: 'Drill the dowel holes with a jig so the edges stay flush.',
      'pocket-screw': 'Drill the pocket holes on the underside of the bottom and the top of the rails, where the legs and worktop hide them.',
      screw: 'Screw through the sides into the panel edges; pilot-drill so the board edges do not split.',
    };
    const cg = carcassJoinGuide(join, t, t);
    const steps: Omit<BuildStep, 'n'>[] = [
      {
        title: 'Prepare the sides', adds: ['kb-side-l', 'kb-side-r'], joints: [],
        dimensions: [
          { from: [0, L, z0], to: [0, top, z0], label: `${H} carcass height` },
          { from: [0, L, z0], to: [0, L, back], label: `${D} carcass depth` },
        ],
        tools: ['Tape measure', 'Square', ...(shelves ? ['Shelf-pin jig', '5mm drill bit'] : []), ...(doorIds.length ? ['Hinge plate jig'] : []), ...(drawerIds.length ? ['Runner jig'] : [])],
        tip: [
          shelves ? 'Drill the shelf-pin holes now while the sides are flat on the bench.' : '',
          doorIds.length ? 'Mark the hinge mounting plates 37 mm in from the front edge, level with the hinge cups.' : '',
          drawerIds.length ? 'Mark the runner lines on both sides from the same edge so the drawers run level.' : '',
          'Mark them as a mirrored pair.',
        ].filter(Boolean).join(' '),
        camera: 'iso',
        guide: guide(
          'The sides carry everything: the hinges, the drawer runners and the shelves. Marking and drilling them flat on the bench is quicker and far more accurate than inside the box.',
          {
            markingOut: [
              `Cut both sides to ${H} × ${D} mm.`,
              'Lay them next to each other, inside faces up, front edges together, so they mirror each other. Write L, R and FRONT on each.',
              ...(doorIds.length ? ['Mark the hinge mounting plate positions on the hinge side: 37 mm in from the front edge, level with the hinge cups on the door (about 100 mm in from the top and bottom of the door).'] : []),
              ...(drawerIds.length ? ['Draw a level line for each runner across both sides, measured up from the bottom end of each side so they match exactly.'] : []),
              ...(shelves ? ['Mark two rows of shelf-pin holes about 37 mm in from the front and back edges.'] : []),
            ],
            how: [
              ...(shelves ? [`Drill the 5 mm shelf-pin holes about 10 mm deep with a shelf-pin jig and depth stop (the board is only ${t} mm thick).`] : []),
              ...(doorIds.length ? ['Drill pilot holes for the hinge mounting plates with a hinge plate jig, or mark them now and fit the plates later.'] : []),
              ...(drawerIds.length ? ['Pilot-drill the runner screw holes on your lines, or wait and fit the runners in step with the drawers.'] : []),
            ],
            checks: ['Hold the two sides inside face to inside face: every mark and hole should line up.'],
            safety: [SAFETY.drill],
            mistakes: [
              'Marking both sides the same way round, so the holes end up on the outside of one. Lay them out as a mirrored pair.',
              'Measuring runner lines from the top on one side and the bottom on the other: the drawer will run crooked.',
            ],
          },
        ),
      },
      {
        title: 'Fix the bottom', adds: ['kb-bottom', ...bottomFix], joints: ['j-bottom-l', 'j-bottom-r'],
        dimensions: [{ from: [t, L, z0], to: [W - t, L, z0], label: `${innerW} inside width` }],
        tools: joinTools[join],
        tip: sink
          ? `The bottom runs the full depth because a sink unit has no back panel. ${joinHow[join]}`
          : `Keep the bottom flush with the front edges of the sides; it stops ${bk}mm short at the back for the back panel. ${joinHow[join]}`,
        camera: 'iso',
        guide: guide(
          'The bottom ties the sides together and carries the legs, so it takes the weight of everything in the cupboard.',
          { markingOut: [`Cut the bottom to ${innerW} × ${bottomDepth} mm. The inside width is ${W} − 2 × ${t} = ${innerW} mm.`] },
          cg,
          {
            how: [sink
              ? 'Set the bottom level with the bottom ends of the sides, running the full depth (a sink unit has no back).'
              : `Set the bottom level with the bottom ends of the sides and flush at the front. It stops ${bk} mm short at the back to leave room for the back panel.`],
            checks: [CHECK.squareCorner],
            safety: [SAFETY.glue],
            mistakes: ['Pushing the bottom to the back instead of keeping it flush at the front.'],
          },
        ),
      },
      {
        title: 'Fix the top rails', adds: ['kb-rail-front', 'kb-rail-back', ...railFix], joints: ['j-rail-front-l', 'j-rail-front-r', 'j-rail-back-l', 'j-rail-back-r'],
        dimensions: [{ from: [0, top, z0], to: [W, top, z0], label: `${W} overall width` }],
        tools: joinTools[join],
        tip: sink
          ? 'The rear rail stands on edge at the back to keep the carcass square without a back panel. Check the diagonals before the glue grabs.'
          : 'Rails instead of a full top: the worktop covers them and is screwed up through the front rail. Check the diagonals before the glue grabs.',
        camera: 'iso',
        guide: guide(
          'A base unit has two rails instead of a full top because the worktop covers it. The rails hold the tops of the sides apart and give you something to screw the worktop to.',
          { markingOut: [`Cut the two rails to ${innerW} × ${rw} mm.`] },
          cg,
          {
            how: [
              'Fix the front rail flat, flush with the tops and front edges of the sides.',
              sink
                ? 'Fix the back rail on edge at the back. With no back panel, this rail is what keeps the box square.'
                : `Fix the back rail flat at the back, ${bk} mm in from the back edge so the back panel can fit behind it.`,
            ],
            checks: [CHECK.diagonals('the front of the carcass'), `Measure the inside width at the top and bottom: both ${innerW} mm.`],
            safety: [SAFETY.glue],
            mistakes: ['Leaving the diagonal check until the glue has set.'],
          },
        ),
      },
    ];
    if (!sink) {
      steps.push({
        title: 'Fit the back panel', adds: ['kb-back'], joints: ['j-back-bottom', 'j-back-rail'],
        dimensions: [{ from: [t, L, back], to: [t, top, back], label: `${H} × ${innerW} back` }],
        tools: ['Drill/driver', '4×16mm screws'],
        tip: 'The back squares the carcass. Fix one corner, check the diagonals, then screw the rest at 150mm centres.',
        camera: 'back',
        guide: guide(
          'Without a back the box can lean sideways (rack). Fixing the back while it is square locks it square.',
          {
            markingOut: [
              `Cut the back to ${H} × ${innerW} mm, using a factory corner of the sheet for one corner.`,
              'Pencil a line on the back over the middle of the bottom and back rail so the screws hit them.',
            ],
            how: [
              'Lay the carcass on its front and drop the back in between the sides.',
              'Pilot-drill and drive one 4 × 16 mm screw at a corner, check the diagonals, push the box square, then screw the opposite corner.',
              'Fix the rest about 150 mm apart.',
            ],
            checks: [CHECK.diagonals('the back')],
            safety: [SAFETY.drill],
            mistakes: ['Screwing all round before checking square.'],
          },
        ),
      });
    }
    steps.push({
      title: 'Fit the legs', adds: legIds, joints: legIds.map((id) => `j-${id}`),
      dimensions: [{ from: [0, 0, 0], to: [0, L, 0], label: `${L} leg height` }],
      tools: ['Drill/driver', '4×16mm screws'],
      tip: `Lay the carcass on its back and screw ${legIds.length} legs under the bottom, the front ones ${Math.round(legZ[0] - z0)}mm back so the plinth clips on in front of them.`,
      camera: 'iso',
      guide: guide(
        'Adjustable legs let you level the unit on an uneven floor, and the plinth clips onto the front ones.',
        {
          markingOut: [
            `Mark the leg positions on the underside: about 30 mm in from each side, the front legs ${Math.round(legZ[0] - z0)} mm back from the front edge, the back legs about 60 mm in from the back${legIds.length > 4 ? ', plus a middle pair on a wide unit' : ''}.`,
          ],
          how: [
            'Lay the carcass on its back (or upside down on a blanket).',
            `Screw each of the ${legIds.length} leg base plates on with four 4 × 16 mm screws, then push or screw the legs into their plates.`,
            `Wind every leg to the same height, ${L} mm, before standing the unit up.`,
          ],
          checks: ['Stand the unit up: it should not rock on a flat floor.'],
          safety: [SAFETY.heavy],
          mistakes: ['Front legs set too far forward: the plinth then cannot sit back under the doors. Keep to the setback.'],
        },
      ),
    });
    if (shelfIds.length) {
      steps.push({
        title: 'Fit the shelves', adds: shelfIds, joints: shelfIds.map((id) => `j-${id}`),
        dimensions: [{ from: [t, L + t, z0 + 20], to: [W - t, L + t, z0 + 20], label: `${innerW - shelfClearance} × ${shelfDepth} shelf` }],
        tools: ['Shelf pins'],
        tip: 'Shelves stop 20mm short of the front so they clear the hinge arms.',
        camera: 'front',
        guide: guide(
          'Shelves sit on pins so you can move them. They stop short of the front so the hinge arms can swing past them.',
          {
            markingOut: [`Cut ${shelfIds.length > 1 ? 'each shelf' : 'the shelf'} to ${innerW - shelfClearance} × ${shelfDepth} mm: ${shelfClearance} mm narrower than the inside so it lifts out, and 20 mm short of the front.`],
            how: ['Push four shelf pins into matching holes on both sides, tilt the shelf in and lower it on.'],
            checks: [CHECK.level, 'Open the door fully: the hinge arm should not touch the shelf.'],
            mistakes: ['Cutting the shelf to the full depth, so the doors hit it as they open.'],
          },
        ),
      });
    }
    if (drawerIds.length) {
      const first = part(drawerIds[0].box[0]);
      const dg = carcassJoinGuide(join, dt, dt);
      steps.push({
        title: drawerIds.length > 1 ? 'Make the drawer boxes' : 'Make the drawer box',
        adds: drawerIds.flatMap((d) => [...d.box, ...d.fix]), joints: drawerIds.flatMap((d) => d.joints),
        dimensions: [{ from: [t + rc, first.position[1], z0], to: [W - t - rc, first.position[1], z0], label: `${boxW} box width (${rc}mm each side for runners)` }],
        tools: [...joinTools[join], 'Pin nailer'],
        tip: `Boxes are ${runner}mm deep to suit ${runner}mm runners. Glue and pin the bottom on square: it holds the box true.`,
        camera: 'iso',
        guide: guide(
          `A drawer box is a small open-topped box. It has to be exactly the right width: ${rc} mm narrower than the opening on each side, which is the space the runner needs. Too wide and it will not go in; too narrow and the runners will not engage.`,
          {
            markingOut: [
              `The box is ${boxW} mm wide overall: the inside width (${innerW} mm) less ${rc} mm each side for the runners.`,
              `Cut the box sides ${runner} mm long (the runner length) and the box front and back ${boxW - 2 * dt} mm long, to fit between the sides.`,
              `Cut the bottom to ${boxW} × ${runner} mm.`,
            ],
          },
          dg,
          {
            how: [
              'Join the front and back between the sides to make an open frame.',
              'Spread glue on the bottom edges and lay the bottom on. Push the box until its corners line up with the bottom\'s square edges, then pin the bottom every 100 mm.',
            ],
            checks: [CHECK.diagonals('each box'), `Each box should measure exactly ${boxW} mm across the outside.`],
            safety: [SAFETY.nailer, SAFETY.glue],
            mistakes: [
              'Building the box a millimetre or two wide: it will not fit between the runners. Measure before the glue sets.',
              'Pinning the bottom on before the box is square, which locks it out of square.',
            ],
          },
        ),
      });
      steps.push({
        title: 'Fit the runners and drawer fronts', adds: drawerIds.flatMap((d) => [...d.runners, d.front]), joints: drawerIds.flatMap((d) => [`j-${d.front.replace(/-face$/, '')}-runners`, `j-${d.front}`]),
        dimensions: [{ from: [g / 2, bands[bands.length - 1].y, 0], to: [W - g / 2, bands[bands.length - 1].y, 0], label: `${W - g} drawer front width` }],
        tools: ['Drill/driver', 'Runner jig', 'Double-sided tape', `${g}mm spacers`],
        tip: `Fix the runners flush with the front of the carcass. Stick each front on with tape, ${g}mm gaps between fronts, then screw it from inside the box.`,
        camera: 'front',
        guide: guide(
          'Runners make the drawers slide. The fronts are fitted last, on the drawers, so you can line them up exactly with the gaps you want.',
          {
            markingOut: [`Cut the drawer fronts ${W - g} mm wide (the unit width less a ${g} mm gap, half each side).`],
            how: [
              `Most runners split into two parts. Unclip them: the outer part screws to the carcass side, the inner part to the drawer box.`,
              'Screw the outer parts to the carcass sides on your runner lines, set back so their front ends are flush with the front edge of the carcass.',
              'Screw the inner parts to the drawer box sides, level with the bottom edge (or as the runner instructions say).',
              'Slide each box in and check it runs smoothly.',
              `Put double-sided tape on the box front, set the drawer front in place with ${g} mm spacers between fronts, and press it on.`,
              'Open the drawer and screw the front on from inside the box with four 25 mm screws.',
            ],
            checks: [
              'Every drawer should slide all the way in and out without catching, and stay shut.',
              `Gaps between fronts should be an even ${g} mm, and the fronts flush with each other.`,
            ],
            safety: [SAFETY.drill],
            mistakes: [
              'Runners fitted at slightly different heights on each side: the drawer twists and sticks. Use the same reference edge for both.',
              'Screws too long through the drawer front. 25 mm screws into an 18 mm front and 15 mm box is the limit.',
            ],
          },
        ),
      });
    }
    if (doorIds.length) {
      const doorW = Math.round(part(doorIds[0]).size.width);
      steps.push({
        title: doorIds.length > 1 ? 'Hang the doors' : 'Hang the door', adds: [...doorIds, ...hingeIds], joints: doorJ,
        dimensions: [{ from: [g / 2, doorBand!.y, 0], to: [g / 2, doorBand!.y + doorBand!.h, 0], label: `${doorBand!.h} × ${doorW} door` }],
        tools: ['35mm Forstner bit', 'Hinge jig', 'Screwdriver'],
        tip: 'Bore the cups 3–5mm from the door edge, clip the hinges onto the mounting plates, then adjust for an even gap.',
        camera: 'front',
        guide: guide(
          'Full-overlay doors cover the front of the carcass. Concealed hinges adjust three ways, so you can even up the gaps after the doors are on.',
          {
            markingOut: [
              `${doorIds.length > 1 ? 'Each door is' : 'The door is'} ${doorBand!.h} × ${doorW} mm.`,
              'On the back of each door, mark the hinge cup centres about 100 mm from the top and bottom, 22.5 mm in from the hinge edge (so the cup edge is 3 to 5 mm from the door edge).',
            ],
            how: [
              'Bore the 35 mm cup holes 13 mm deep with a Forstner bit in a hinge jig or drill stand.',
              'Press the hinges into the cups square to the edge and screw them in.',
              'Screw the mounting plates to the carcass sides at the positions you marked in step 1.',
              'Clip each hinge onto its plate and adjust: the front screw moves the door sideways, the rear screw in and out, and the plate slots up and down.',
            ],
            checks: [`Gaps should be even, with the door edge ${g / 2} mm in from the side of the unit. Open and close: nothing should rub.`],
            safety: [SAFETY.drill],
            mistakes: [
              'Boring the cup too deep and breaking through the door face. Set 13 mm and test on scrap first.',
              'Hinges on the wrong edge of the door. Mark the hinge edge first.',
            ],
          },
        ),
      });
    }
    steps.push({
      title: plinth ? 'Install and fit the plinth' : 'Install the unit', adds: plinth ? ['kb-plinth'] : [], joints: plinth ? ['j-plinth'] : [],
      dimensions: [{ from: [W, 0, back], to: [W, top + WORKTOP, back], label: `${top + WORKTOP} worktop height (with a ${WORKTOP}mm worktop)` }],
      tools: ['Spirit level', 'Drill/driver', ...(plinth ? ['Plinth clips'] : [])],
      tip: `Level the unit on its legs, screw neighbouring units together through the sides and fix the ${sink ? 'rear rail' : 'back rail'} to the wall.${plinth ? ` Clip the plinth to the front legs, ${ps}mm back from the face of the doors.` : ''}`,
      camera: 'iso',
      guide: guide(
        'A kitchen run only looks right if every unit is level and in line, so the worktop sits flat on all of them.',
        {
          how: [
            'Find the highest point of the floor along the run and start the units from there.',
            'Set the unit in place and wind the legs up or down until it is level across the front, across the sides, and front to back.',
            `Clamp neighbouring units together, fronts flush, and screw through the sides (where the hinge plates will hide the heads).`,
            `Fix the ${sink ? 'rear rail' : 'back rail'} to the wall with plugs and screws, packing behind it if the wall is not straight.`,
            ...(plinth ? [`Clip the plinth clips onto the front legs and push the plinth on, ${ps} mm back from the face of the doors.`] : []),
          ],
          checks: [CHECK.level, `The top of the carcass should be ${top} mm from the floor.`],
          safety: [SAFETY.electric, SAFETY.heavy],
          mistakes: [
            'Starting from the low point of the floor: the units then sit too low at the high point and you cannot wind the legs down any further.',
            'Pulling a unit to an uneven wall when screwing it. Pack behind the rail instead.',
          ],
        },
      ),
    });

    return {
      templateId: this.id,
      overall: { width: W, height: top, depth: back },
      parts,
      joints,
      steps: finishSteps(this.id, steps),
      beforeYouStart: beforeYouStart([
        'Check where pipes, sockets and cables are before you plan the run, and leave the sink unit back open for them.',
        'Buy hinges, runners and legs before you cut anything, and read their instructions: the sizes in this plan suit 35 mm hinges and 12.7 mm ball-bearing runners.',
      ]),
    };
  }
}
