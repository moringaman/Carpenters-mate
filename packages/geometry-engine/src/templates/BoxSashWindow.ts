import { Template } from '../Template';
import { cutLength, cutListFromModel, placePart, Orientation } from '../assembly';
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
import { buttJoin, joinSelect, joinWording, pickJoin } from '../joinery';
import type { JoinMethod } from '@carpenters-mate/shared-types';
import {
  BACK_BEDDING, glassOnlyThickness, glazingDescription, glazingSelect, glazingSpec, isSealedUnit,
  minSashThickness, sealedRebateWidth, unitThickness,
} from '../glazing';

/** Pocket holes would show on a sash and cut into the glazing rebate, so they are not offered. */
const SASH_JOINS: JoinMethod[] = ['mortise-tenon', 'dowel', 'screw'];

const GLASS_DENSITY = 2500;
const IRON_DENSITY = 7200;
const DEFAULT_SPECIES = 'pine';

/** Density (kg/m³) of the selected species; falls back to pine. */
export function speciesDensity(species?: string): number {
  const found = woodSpeciesOptions.find((s) => s.value === species);
  return (found ?? woodSpeciesOptions.find((s) => s.value === DEFAULT_SPECIES)!).density;
}

/**
 * Traditional box sash window.
 *
 * Layout (x right, y up, z from outside to inside; origin bottom-left at the
 * front of the cill nose):
 *
 *  Plan through a jamb, left to right:  back lining | weight pocket | pulley stile | opening
 *  Depth, front to back:  cill nose | outer lining | top sash | parting bead |
 *                         bottom sash | staff bead | inner lining
 *
 * Sizes for both sashes are derived so the meeting rails line up in the same
 * band when both sashes are closed. Sash corners are mortise and tenon (rails
 * carry tenons, stiles carry mortises) or, if chosen, dowelled or screwed butt
 * joints with the rails cut to shoulder length. The top sash stiles carry horns, and all sash members are rebated for glass.
 * Weights are sized to balance their sash (half the sash weight each).
 *
 * Glazing is single 4 mm glass in putty by default, or a sealed unit (slimline,
 * double or triple). A unit sets the rebate (front cover + unit + back bedding
 * wide, deep enough to hide the edge seal), adds pinned glazing beads for the
 * thicker units, and raises the sash thickness to the next standard stock size
 * that leaves enough timber behind the rebate (e.g. 57 mm for 24 mm units).
 */
export class BoxSashWindow implements Template {
  readonly id = 'box-sash';
  readonly name = 'Box Sash Window';
  readonly description = 'Traditional box sash window with weighted sashes';
  readonly inputs: TemplateInput[] = [
    { key: 'H', label: 'Overall Height', unit: 'mm', default: 1200, min: 600, max: 3600 },
    { key: 'W', label: 'Overall Width', unit: 'mm', default: 900, min: 450, max: 3000 },
    { key: 'timberThickness', label: 'Sash Thickness', unit: 'mm', default: 44, min: 30, max: 80, hint: 'Raised automatically if the glazing needs thicker sashes' },
    { key: 'boxLiningThickness', label: 'Box Lining Thickness', unit: 'mm', default: 18, min: 9, max: 32 },
    // ── Advanced: shop sizes a joiner may change ──
    { key: 'stileWidth', label: 'Sash Stile Width', unit: 'mm', default: 44, min: 30, max: 100, advanced: true },
    { key: 'railWidth', label: 'Sash Rail Width', unit: 'mm', default: 44, min: 30, max: 150, advanced: true, hint: 'Top rail of the top sash, bottom rail of the bottom sash' },
    { key: 'meetingRailWidth', label: 'Meeting Rail Width', unit: 'mm', default: 56, min: 35, max: 120, advanced: true },
    { key: 'hornLength', label: 'Horn Length', unit: 'mm', default: 75, min: 0, max: 150, advanced: true, hint: '0 = no horns' },
    { key: 'tenonLength', label: 'Tenon Length', unit: 'mm', default: 38, min: 15, max: 100, advanced: true, hint: 'Mortise & tenon only; no longer than the stile width' },
    { key: 'rebateDepth', label: 'Glazing Rebate Depth', unit: 'mm', default: 12, min: 6, max: 25, advanced: true, hint: 'Sealed units need at least 14-18 mm to hide the edge seal' },
    { key: 'cillThickness', label: 'Cill Thickness', unit: 'mm', default: 70, min: 40, max: 120, advanced: true },
    { key: 'cillSlope', label: 'Cill Slope', unit: '°', default: 10, min: 0, max: 20, advanced: true },
    { key: 'pulleyStileThickness', label: 'Pulley Stile Thickness', unit: 'mm', default: 25, min: 18, max: 40, advanced: true },
    { key: 'partingBeadThickness', label: 'Parting Bead Thickness', unit: 'mm', default: 10, min: 6, max: 16, advanced: true },
    { key: 'partingBeadWidth', label: 'Parting Bead Width', unit: 'mm', default: 22, min: 15, max: 35, advanced: true, hint: '8 mm of it sits in the groove' },
    { key: 'staffBeadThickness', label: 'Staff Bead Thickness', unit: 'mm', default: 16, min: 10, max: 25, advanced: true },
    { key: 'staffBeadWidth', label: 'Staff Bead Width', unit: 'mm', default: 25, min: 15, max: 45, advanced: true },
    { key: 'clearance', label: 'Glass Clearance', unit: 'mm', default: 3, min: 1, max: 6, advanced: true, hint: 'Glass cut this much under the rebate size (sealed units: at least 6)' },
    { key: 'sashClearance', label: 'Sash Running Clearance', unit: 'mm', default: 2, min: 0.5, max: 5, advanced: true },
  ];
  readonly selects = [
    {
      key: 'species',
      label: 'Timber Species',
      options: woodSpeciesOptions.map(({ value, label }) => ({ value, label })),
      default: DEFAULT_SPECIES,
    },
    joinSelect('joints', 'Sash Joints', SASH_JOINS, 'mortise-tenon'),
    glazingSelect(),
  ];
  readonly defaults = {
    stileWidth: 44,
    railWidth: 44,
    /** Meeting rails are wider than the other rails so they seal against each other. */
    meetingRailWidth: 56,
    tenonLength: 38,
    rebateDepth: 12,
    /** Glass is cut this much smaller than the rebate-to-rebate size. */
    clearance: 3,
    hornLength: 75,
    cillThickness: 70,
    /** How far the cill nose projects in front of the outer lining. */
    cillProjection: 60,
    cillSlope: 10,
    weightPocketWidth: 75,
    pulleyStileThickness: 25,
    backLiningThickness: 9,
    /** How far the outer and head linings stand proud of the pulley stile to stop the top sash. */
    liningLip: 12,
    partingBeadThickness: 10,
    partingBeadWidth: 22,
    staffBeadThickness: 16,
    staffBeadWidth: 25,
    /** Running clearance between each sash and its neighbours. */
    sashClearance: 2,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const model = this.model(inputs, selects);
    const g = glazingSpec(selects?.glazing);
    const massOf = sashMass(model.parts, speciesDensity(selects?.species), glassOnlyThickness(g));
    const topSashWeight = massOf('top');
    const bottomSashWeight = massOf('bot');
    const totalWeight = topSashWeight + bottomSashWeight;
    const glass = model.parts.find((p) => p.id === 'glass-top')!;
    return {
      templateId: this.id,
      inputs,
      selects,
      defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) },
      cutList: cutListFromModel(model),
      glass: { height: glass.size.length, width: glass.size.width, thickness: glass.size.thickness, spec: glass.spec, panes: 2 },
      weights: { topSashWeight, bottomSashWeight, totalWeight, counterweightPerSide: totalWeight / 2 },
    };
  }

  model(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const v = resolveInputs(this.inputs, inputs);
    const { H, W, timberThickness: enteredT, boxLiningThickness: b } = v;
    const d = { ...this.defaults, ...v };
    // ── Glazing: a sealed unit sets the rebate and may need thicker sashes ──
    const g = glazingSpec(selects?.glazing);
    const sealed = isSealedUnit(g);
    const unitT = unitThickness(g);
    const T = Math.max(enteredT, minSashThickness(g));
    const thickened = T > enteredT;
    const rd = Math.max(d.rebateDepth, g.minRebateDepth);
    const clearance = Math.max(d.clearance, g.minClearance);
    const beaded = g.retention === 'bead';
    /** Rebate width across the thickness, from the outside face. */
    const rebW = sealed ? sealedRebateWidth(g) : Math.round(T / 3) + 2;
    /** Glass/unit face, back from the sash's outside face. */
    const glassZ = g.frontCover;
    const glassSpec = glazingDescription(g);
    const sw = d.stileWidth, rw = d.railWidth, tl = d.tenonLength;
    const mrW = d.meetingRailWidth;
    const join = pickJoin(selects?.joints, SASH_JOINS, 'mortise-tenon');
    const isMT = join === 'mortise-tenon';
    if (isMT && tl > sw) throw new InputError('tenonLength', `Tenon length (${tl} mm) can't be longer than the stile width (${sw} mm)`);
    if (rd >= Math.min(sw, rw, mrW) / 2) throw new InputError('rebateDepth', `Rebate depth (${rd} mm) must be less than half the narrowest sash member (${Math.min(sw, rw, mrW)} mm)`);
    if (d.partingBeadWidth <= 8) throw new InputError('partingBeadWidth', 'Parting bead must be wider than its 8 mm groove');
    const cT = d.cillThickness, zf = d.cillProjection;
    const wp = d.weightPocketWidth, ps = d.pulleyStileThickness, bl = d.backLiningThickness;
    const pbT = d.partingBeadThickness, pbW = d.partingBeadWidth, pbGroove = 8, pbProj = pbW - pbGroove;
    const sbT = d.staffBeadThickness, sbW = d.staffBeadWidth, cz = d.sashClearance;
    const density = speciesDensity(selects?.species);

    // ── Key positions ──────────────────────────────────────────────────────
    const x0 = bl + wp + ps; // face of the left pulley stile
    const x1 = W - x0; // face of the right pulley stile
    if (x1 - x0 < 2 * sw + 100) throw new InputError('W', `Overall width ${W} mm is too narrow for the box frame and sashes (needs at least ${Math.ceil(2 * x0 + 2 * sw + 100)} mm)`);
    const zb = zf + b; // back of the outer lining = front of the box
    const D = 4 * cz + 2 * T + pbT + sbT; // depth of the box (pulley stile width)
    const depth = zb + D + b;
    const Ht = H - ps; // underside of the head
    const openH = Ht - cT;
    const hs = (openH + mrW) / 2; // sash height: meeting rails share one band
    if (hs < rw + mrW + 100) throw new InputError('H', `Overall height ${H} mm is too low for the sashes (needs at least ${Math.ceil(H + 2 * (rw + mrW + 100 - hs))} mm)`);
    const sx0 = x0 + cz, sx1 = x1 - cz; // sash left/right edges
    const sashW = sx1 - sx0;
    const zTop = zb + cz; // top (outer) sash front face
    const zPb = zTop + T + cz; // parting bead front face
    const zBot = zPb + pbT + cz; // bottom (inner) sash front face
    const zSb = zBot + T + cz; // staff bead front face
    const E = Math.max(W, H) * 0.3;

    const parts: PartInstance[] = [];
    type P = {
      id: string; partSpecId: string; name: string; specName?: string; category: PartCategory; material: string;
      length: number; width: number; thickness: number; group: string; explode: Vec3; explode2?: Vec3;
      features?: Feature[]; notes?: string; spec?: string;
    };
    const add = (p: P, min: Vec3, o: Orientation) => {
      const { length, width, thickness, features = [], ...rest } = p;
      parts.push(placePart({ ...rest, size: { length, width, thickness }, features }, min, o));
    };

    // ── Sashes ─────────────────────────────────────────────────────────────
    const thickNote = thickened ? `${T} mm thick to take ${unitT} mm units` : undefined;
    const rebateTip = sealed
      ? `Cut the glazing rebates ${rebW}mm wide and ${rd}mm deep before assembly: ${g.frontCover}mm ${beaded ? 'bead' : 'putty'} + ${unitT}mm unit + ${BACK_BEDDING}mm bedding. Long-and-short shoulders keep the ${isMT ? 'tenons' : 'fixings'} in the timber behind the rebate.`
      : `Cut the ${rd}mm glazing rebates before assembly.`;
    const timber = { category: 'solid' as const, material: speciesMaterial(selects?.species) };
    const tenon = (face: 'end-left' | 'end-right', railWidth: number): Feature =>
      ({ type: 'tenon', face, dims: { length: tl, width: Math.round(railWidth * 0.75), depth: Math.round(T / 3) } });
    const rebate = (face: Feature['face'], length: number): Feature =>
      ({ type: 'rebate', face, dims: { length, width: rebW, depth: rd }, offset: 0, note: `Glazing rebate, outside face${sealed ? ` (${rebW} × ${rd} for ${unitT} mm units)` : ''}` });
    const mortise = (face: Feature['face'], railWidth: number, offset: number): Feature =>
      ({ type: 'mortise', face, dims: { length: Math.round(railWidth * 0.75), width: Math.round(T / 3), depth: tl }, offset });

    const sash = (which: 'top' | 'bot') => {
      const isTop = which === 'top';
      const yb = isTop ? Ht - hs : cT; // bottom of sash
      const z = isTop ? zTop : zBot;
      const pre = isTop ? 'ts' : 'bs';
      const spec = isTop ? 'sash-top' : 'sash-bot';
      const label = isTop ? 'Top sash' : 'Bottom sash';
      // rails: top sash = top rail + meeting rail (bottom); bottom sash = meeting rail (top) + bottom rail
      const upperRailW = isTop ? rw : mrW;
      const lowerRailW = isTop ? mrW : rw;
      const s1: Vec3 = isTop ? [0, E * 0.15, -E * 1.6] : [0, -E * 0.05, E * 1.6];
      // stile mortises: lower rail at offset (rail centred), upper rail near the top
      const lowerOff = (lowerRailW - Math.round(lowerRailW * 0.75)) / 2;
      const upperOff = hs - upperRailW + (upperRailW - Math.round(upperRailW * 0.75)) / 2;
      const stileFeatures = (inner: Feature['face']): Feature[] => [
        ...(isMT ? [mortise(inner, lowerRailW, lowerOff), mortise(inner, upperRailW, upperOff)] : []),
        rebate(inner, hs),
        ...(isTop && d.hornLength > 0 ? [{ type: 'horn', face: 'end-left', dims: { length: d.hornLength, width: sw, depth: T }, note: 'Horn below the meeting rail' } as Feature] : []),
      ];
      const stile = { ...timber, partSpecId: `${spec}-stile`, specName: `${label} stiles`, length: hs, width: sw, thickness: T, group: isTop ? "top-sash" : "bottom-sash", notes: thickNote };
      add({ ...stile, id: `${pre}-stile-l`, name: `${label} left stile`, explode: s1, explode2: [-E * 0.5, 0, 0], features: stileFeatures('edge-bottom') }, [sx0, yb, z], 'YXZ');
      add({ ...stile, id: `${pre}-stile-r`, name: `${label} right stile`, explode: s1, explode2: [E * 0.5, 0, 0], features: stileFeatures('edge-top') }, [sx1 - sw, yb, z], 'YXZ');

      const railLen = sashW - 2 * sw;
      const upperId = isTop ? 'ts-rail-top' : 'bs-rail-meet';
      const lowerId = isTop ? 'ts-rail-meet' : 'bs-rail-bot';
      add({
        ...timber, id: upperId, partSpecId: isTop ? 'sash-top-rail-t' : 'sash-bot-rail-t',
        name: isTop ? 'Top sash top rail' : 'Bottom sash meeting rail', length: railLen, width: upperRailW, thickness: T,
        group: isTop ? "top-sash" : "bottom-sash", explode: s1, explode2: [0, E * 0.45, 0],
        features: [...(isMT ? [tenon('end-left', upperRailW), tenon('end-right', upperRailW)] : []), rebate('edge-bottom', railLen)],
        notes: joinNotes(isTop ? undefined : 'Meeting rail; dovetailed in traditional work', thickNote),
      }, [sx0 + sw, yb + hs - upperRailW, z], 'XYZ');
      add({
        ...timber, id: lowerId, partSpecId: isTop ? 'sash-top-rail-b' : 'sash-bot-rail-b',
        name: isTop ? 'Top sash meeting rail' : 'Bottom sash bottom rail', length: railLen, width: lowerRailW, thickness: T,
        group: isTop ? "top-sash" : "bottom-sash", explode: s1, explode2: [0, -E * 0.45, 0],
        features: [...(isMT ? [tenon('end-left', lowerRailW), tenon('end-right', lowerRailW)] : []), rebate('edge-top', railLen)],
        notes: joinNotes(isTop ? 'Meeting rail; dovetailed in traditional work' : undefined, thickNote),
      }, [sx0 + sw, yb, z], 'XYZ');

      // glass sits in the rebates, set back from the outside face for putty or a bead
      const gW = railLen + 2 * rd - clearance;
      const gH = hs - upperRailW - lowerRailW + 2 * rd - clearance;
      const group = isTop ? "top-sash" : "bottom-sash";
      add({
        id: `glass-${which}`, partSpecId: `glass-${which}`, name: `${label} ${sealed ? 'sealed unit' : 'glass'}`, category: 'glass', material: 'glass',
        length: gH, width: gW, thickness: unitT, group, explode: s1,
        explode2: [0, 0, (isTop ? -1 : 1) * E * 0.35], spec: glassSpec,
        notes: !sealed ? 'Bedded in putty'
          : beaded ? `On setting blocks, ${BACK_BEDDING} mm back bedding, held by pinned glazing beads`
          : `On setting blocks, ${BACK_BEDDING} mm back bedding, fronted with unit-compatible putty`,
      }, [sx0 + sw - rd + clearance / 2, yb + lowerRailW - rd + clearance / 2, z + glassZ], 'YXZ');
      // glazing beads fill the front of the rebate: sides full height, top and bottom between them
      const beadIds: string[] = [];
      if (beaded) {
        const openY0 = yb + lowerRailW - rd, openH = hs - upperRailW - lowerRailW + 2 * rd;
        const bead = { ...timber, width: rd, thickness: g.frontCover, group, explode: s1, notes: 'Pinned, not glued, so the unit can be replaced' };
        const bs = isTop ? 'sash-top-bead' : 'sash-bot-bead';
        const out = (isTop ? -1 : 1) * E * 0.5;
        add({ ...bead, id: `${pre}-bead-l`, partSpecId: `${bs}-side`, specName: `${label} side glazing beads`, name: `${label} left glazing bead`, length: openH, explode2: [-E * 0.1, 0, out] }, [sx0 + sw - rd, openY0, z], 'YXZ');
        add({ ...bead, id: `${pre}-bead-r`, partSpecId: `${bs}-side`, specName: `${label} side glazing beads`, name: `${label} right glazing bead`, length: openH, explode2: [E * 0.1, 0, out] }, [sx1 - sw, openY0, z], 'YXZ');
        add({ ...bead, id: `${pre}-bead-t`, partSpecId: `${bs}-end`, specName: `${label} top and bottom glazing beads`, name: `${label} top glazing bead`, length: railLen, explode2: [0, E * 0.1, out] }, [sx0 + sw, yb + hs - upperRailW, z], 'XYZ');
        add({ ...bead, id: `${pre}-bead-b`, partSpecId: `${bs}-end`, specName: `${label} top and bottom glazing beads`, name: `${label} bottom glazing bead`, length: railLen, explode2: [0, -E * 0.1, out] }, [sx0 + sw, yb + lowerRailW - rd, z], 'XYZ');
        beadIds.push(`${pre}-bead-l`, `${pre}-bead-r`, `${pre}-bead-t`, `${pre}-bead-b`);
      }
      // butt-jointed corners: dowels or plugged screws through the stiles
      const fixingIds: string[] = [];
      const cornerJ: Joint[] = [];
      if (!isMT) {
        const byId = (id: string) => parts.find((p) => p.id === id)!;
        for (const rail of [upperId, lowerId]) {
          for (const side of ['l', 'r'] as const) {
            const { joint, fixings } = buttJoin(join, { id: `j-${rail}-${pre}-stile-${side}`, rail: byId(rail), post: byId(`${pre}-stile-${side}`), end: side === 'l' ? 'left' : 'right', hidden: 1, ...(sealed ? { clearFront: rebW } : {}) });
            cornerJ.push(joint);
            parts.push(...fixings);
            fixingIds.push(...fixings.map((f) => f.id));
          }
        }
      }
      return { yb, z, upperId, lowerId, gH, gW, fixingIds, cornerJ, beadIds };
    };
    const top = sash('top');
    const bot = sash('bot');

    // ── Box frame ──────────────────────────────────────────────────────────
    const frame = { category: 'solid' as const, material: 'pine' };
    const cillRun = zf; // sloped weathering on the projecting nose
    add({
      ...frame, id: 'cill', partSpecId: 'box-cill', name: 'Cill', length: W, width: depth, thickness: cT, group: 'frame',
      explode: [0, 0, 0], explode2: [0, -E * 0.6, 0],
      features: [
        { type: 'bevel', face: 'back', dims: { length: W, width: cillRun, depth: Math.round(cillRun * Math.tan((d.cillSlope * Math.PI) / 180)) }, angle: d.cillSlope, note: `Weathered ${d.cillSlope}° to shed water` },
        { type: 'housing', face: 'back', dims: { length: ps, width: D, depth: 0 }, offset: bl + wp, across: zb + D / 2 - depth / 2, note: 'Pulley stile seat' },
        { type: 'housing', face: 'back', dims: { length: ps, width: D, depth: 0 }, offset: W - x0, across: zb + D / 2 - depth / 2, note: 'Pulley stile seat' },
      ],
      notes: 'Hardwood or durable softwood',
    }, [0, 0, 0], 'XZY');

    const headLen = W - 2 * bl;
    add({
      ...frame, id: 'head', partSpecId: 'box-head', name: 'Head', length: headLen, width: D, thickness: ps, group: 'frame',
      explode: [0, 0, 0], explode2: [0, E * 0.7, 0],
      features: [
        { type: 'groove', face: 'face', dims: { length: headLen, width: pbT, depth: pbGroove }, offset: 0, across: zPb + pbT / 2 - (zb + D / 2), note: 'Parting bead groove' },
        { type: 'housing', face: 'face', dims: { length: ps, width: D, depth: 0 }, offset: wp, note: 'Left pulley stile' },
        { type: 'housing', face: 'face', dims: { length: ps, width: D, depth: 0 }, offset: headLen - wp - ps, note: 'Right pulley stile' },
      ],
    }, [bl, Ht, zb], 'XZY');

    const psLen = Ht - cT;
    const pocketLen = Math.min(300, psLen * 0.35);
    const pocketY = cT + 150;
    const pocketZ0 = zb + D / 2 + 3, pocketZ1 = zb + D - 4;
    const pulleyH = 70, pulleyW = 25, pulleyDepth = 45, pulleyY = Ht - 130;
    const trackTop = zTop + T / 2, trackBot = zBot + T / 2;
    for (const side of ['l', 'r'] as const) {
      const left = side === 'l';
      const sgn = left ? -1 : 1;
      const xPs = left ? bl + wp : x1;
      const face: Feature['face'] = left ? 'face' : 'back';
      const across = (zc: number) => zc - (zb + D / 2);
      add({
        ...frame, id: `ps-${side}`, partSpecId: 'box-pulley-stile', specName: 'Pulley Stiles', name: `${left ? 'Left' : 'Right'} pulley stile`,
        length: psLen, width: D, thickness: ps, group: 'frame', explode: [0, 0, 0], explode2: [sgn * E * 0.7, 0, 0],
        features: [
          { type: 'groove', face, dims: { length: psLen, width: pbT, depth: pbGroove }, offset: 0, across: across(zPb + pbT / 2), note: 'Parting bead groove' },
          { type: 'pocket', face, dims: { length: pocketLen, width: pocketZ1 - pocketZ0, depth: ps }, offset: pocketY - cT, across: across((pocketZ0 + pocketZ1) / 2), note: 'Pocket for fitting the weights' },
          { type: 'mortise', face, dims: { length: pulleyH, width: pulleyW, depth: ps }, offset: pulleyY - cT, across: across(trackTop), note: 'Top sash pulley' },
          { type: 'mortise', face, dims: { length: pulleyH, width: pulleyW, depth: ps }, offset: pulleyY - cT, across: across(trackBot), note: 'Bottom sash pulley' },
        ],
        notes: 'Housed into cill and head',
      }, [xPs, cT, zb], 'YZX');
      add({
        ...frame, id: `pocket-${side}`, partSpecId: 'box-pocket-piece', specName: 'Pocket Pieces', name: `${left ? 'Left' : 'Right'} pocket piece`,
        length: pocketLen, width: pocketZ1 - pocketZ0, thickness: ps, group: 'frame', explode: [0, 0, 0], explode2: [sgn * E * 0.7, 0, E * 0.5],
        notes: 'Cut from the pulley stile, screwed back',
      }, [xPs, pocketY, pocketZ0], 'YZX');
      for (const [track, zc, label] of [['t', trackTop, 'top'], ['b', trackBot, 'bottom']] as const) {
        add({
          id: `pulley-${track}${side}`, partSpecId: 'pulley', specName: 'Sash Pulleys', name: `${left ? 'Left' : 'Right'} ${label} sash pulley`,
          category: 'hardware', material: 'brass', length: pulleyH, width: pulleyW, thickness: pulleyDepth, group: 'hardware',
          explode: [0, 0, 0], explode2: [sgn * E * 0.9, 0, 0], notes: '2" axle pulley',
        }, [left ? x0 - pulleyDepth : x1, pulleyY, zc - pulleyW / 2], 'YZX');
      }

      // linings
      const olW = x0 + d.liningLip;
      add({
        ...frame, id: `ol-${side}`, partSpecId: 'box-lining-ext', specName: 'Outer Linings', name: `${left ? 'Left' : 'Right'} outer lining`,
        length: H - cT, width: olW, thickness: b, group: 'linings', explode: [0, 0, 0], explode2: [sgn * E * 0.3, 0, -E * 0.9],
        notes: `Stands ${d.liningLip}mm proud of the pulley stile to stop the top sash`,
      }, [left ? 0 : W - olW, cT, zf], 'YXZ');
      add({
        ...frame, id: `il-${side}`, partSpecId: 'box-lining-int', specName: 'Inner Linings', name: `${left ? 'Left' : 'Right'} inner lining`,
        length: H - cT, width: x0, thickness: b, group: 'linings', explode: [0, 0, 0], explode2: [sgn * E * 0.3, 0, E * 0.9],
      }, [left ? 0 : x1, cT, zb + D], 'YXZ');
      add({
        ...frame, id: `bl-${side}`, partSpecId: 'box-back-lining', specName: 'Back Linings', name: `${left ? 'Left' : 'Right'} back lining`,
        length: psLen, width: D, thickness: bl, group: 'linings', explode: [0, 0, 0], explode2: [sgn * E * 1.2, 0, 0],
      }, [left ? 0 : W - bl, cT, zb], 'YZX');

      // parting slip hangs from the head between the two weights
      const slipLen = Math.round(psLen * 0.6);
      add({
        ...frame, id: `slip-${side}`, partSpecId: 'box-parting-slip', specName: 'Parting Slips', name: `${left ? 'Left' : 'Right'} parting slip`,
        length: slipLen, width: wp - 4, thickness: 6, group: 'frame', explode: [0, 0, 0], explode2: [sgn * E * 1.0, E * 0.3, 0],
        notes: 'Keeps the two weights apart',
      }, [left ? bl + 2 : x1 + ps + 2, Ht - slipLen, zb + D / 2 - 3], 'YXZ');

      // beads
      add({
        ...frame, id: `pb-${side}`, partSpecId: 'parting-bead', specName: 'Parting Beads', name: `${left ? 'Left' : 'Right'} parting bead`,
        length: psLen, width: pbW, thickness: pbT, group: 'beads', explode: [0, 0, 0], explode2: [sgn * E * 0.4, 0, 0],
      }, [left ? x0 - pbGroove : x1 - pbProj, cT, zPb], 'YXZ');
      add({
        ...frame, id: `sb-${side}`, partSpecId: 'staff-bead', specName: 'Staff Beads', name: `${left ? 'Left' : 'Right'} staff bead`,
        length: Ht - sbW - cT, width: sbW, thickness: sbT, group: 'beads', explode: [sgn * E * 0.35, 0, E * 0.5],
        notes: 'Screwed, so the bottom sash can come out',
      }, [left ? x0 : x1 - sbW, cT, zSb], 'YXZ');
    }

    // head linings and beads
    const ohLen = W - 2 * (x0 + d.liningLip);
    add({ ...frame, id: 'ol-head', partSpecId: 'box-lining-ext-head', specName: 'Outer Head Lining', name: 'Outer head lining', length: ohLen, width: ps + d.liningLip, thickness: b, group: 'linings', explode: [0, 0, 0], explode2: [0, E * 0.4, -E * 0.9] }, [x0 + d.liningLip, Ht - d.liningLip, zf], 'XYZ');
    add({ ...frame, id: 'il-head', partSpecId: 'box-lining-int-head', specName: 'Inner Head Lining', name: 'Inner head lining', length: x1 - x0, width: ps, thickness: b, group: 'linings', explode: [0, 0, 0], explode2: [0, E * 0.4, E * 0.9] }, [x0, Ht, zb + D], 'XYZ');
    add({ ...frame, id: 'pb-head', partSpecId: 'parting-bead-head', specName: 'Head Parting Bead', name: 'Head parting bead', length: x1 - x0 - 2 * pbProj, width: pbW, thickness: pbT, group: 'beads', explode: [0, 0, 0], explode2: [0, E * 0.5, 0] }, [x0 + pbProj, Ht - pbProj, zPb], 'XYZ');
    add({ ...frame, id: 'sb-head', partSpecId: 'staff-bead-head', specName: 'Head Staff Bead', name: 'Head staff bead', length: x1 - x0, width: sbW, thickness: sbT, group: 'beads', explode: [0, E * 0.35, E * 0.5] }, [x0, Ht - sbW, zSb], 'XYZ');

    // ── Weights: each sash hangs on two, each half the sash weight ─────────
    const massOf = sashMass(parts, density, glassOnlyThickness(g));
    const wSec = 40; // square weight section, mm
    const maxWl = psLen - 200;
    const weightLen = (kg: number) => Math.min(maxWl, Math.round(((kg / 2) / (IRON_DENSITY * (wSec / 1000) ** 2)) * 1000));
    const topKg = massOf('top');
    const botKg = massOf('bot');
    const wlTop = weightLen(topKg), wlBot = weightLen(botKg);
    const halfD = D / 2 - 3;
    for (const side of ['l', 'r'] as const) {
      const left = side === 'l';
      const sgn = left ? -1 : 1;
      const xw = left ? bl + 4 : W - bl - 4 - wSec;
      add({
        id: `wt-top-${side}`, partSpecId: 'weight-top', specName: 'Top Sash Weights', name: `${left ? 'Left' : 'Right'} top sash weight`,
        category: 'hardware', material: 'iron', length: wlTop, width: wSec, thickness: wSec, group: 'weights',
        explode: [0, 0, 0], explode2: [sgn * E * 1.5, -E * 0.2, 0], notes: `${(topKg / 2).toFixed(1)} kg cast iron, outer side of the pocket`,
      }, [xw, cT + 20, zb + (halfD - wSec) / 2], 'YXZ');
      add({
        id: `wt-bot-${side}`, partSpecId: 'weight-bot', specName: 'Bottom Sash Weights', name: `${left ? 'Left' : 'Right'} bottom sash weight`,
        category: 'hardware', material: 'iron', length: wlBot, width: wSec, thickness: wSec, group: 'weights',
        explode: [0, 0, 0], explode2: [sgn * E * 1.5, E * 0.2, 0], notes: `${(botKg / 2).toFixed(1)} kg cast iron, inner side of the pocket`,
      }, [xw, Ht - 150 - wlBot, zb + D / 2 + 3 + (halfD - wSec) / 2], 'YXZ');
    }

    // ── Joints ─────────────────────────────────────────────────────────────
    const mt = (rail: string, stile: string, railWidth: number): Joint =>
      ({ id: `j-${rail}-${stile}`, type: 'mortise-tenon', parts: [rail, stile], dims: { tenonLength: tl, tenonWidth: Math.round(railWidth * 0.75), tenonThickness: Math.round(T / 3) } });
    const glazing = (which: 'top' | 'bot', members: string[]): Joint[] =>
      members.map((m) => ({ id: `j-glass-${which}-${m}`, type: 'glazing', parts: [`glass-${which}`, m], dims: { rebateDepth: rd } }));
    // each bead is pinned to the member whose rebate it sits in
    const beadJ = (pre: 'ts' | 'bs', upper: string, lower: string): Joint[] => !beaded ? [] : ([
      ['l', `${pre}-stile-l`], ['r', `${pre}-stile-r`], ['t', upper], ['b', lower],
    ] as const).map(([s, m]) => ({ id: `j-${pre}-bead-${s}`, type: 'glue-pin', parts: [`${pre}-bead-${s}`, m], dims: { pinLength: 25, spacing: 150 } }));
    const sashJoints = (pre: 'ts' | 'bs', upper: string, lower: string, upperW: number, lowerW: number) => [
      mt(upper, `${pre}-stile-l`, upperW), mt(upper, `${pre}-stile-r`, upperW),
      mt(lower, `${pre}-stile-l`, lowerW), mt(lower, `${pre}-stile-r`, lowerW),
    ];
    const tsJ = isMT ? sashJoints('ts', top.upperId, top.lowerId, rw, mrW) : top.cornerJ;
    const bsJ = isMT ? sashJoints('bs', bot.upperId, bot.lowerId, mrW, rw) : bot.cornerJ;
    const glassJ = [
      ...glazing('top', ['ts-stile-l', 'ts-stile-r', top.upperId, top.lowerId]),
      ...glazing('bot', ['bs-stile-l', 'bs-stile-r', bot.upperId, bot.lowerId]),
      ...beadJ('ts', top.upperId, top.lowerId),
      ...beadJ('bs', bot.upperId, bot.lowerId),
    ];
    const pin = { pinLength: 40, spacing: 150 };
    const j = (id: string, type: Joint['type'], a: string, b2: string, dims: Record<string, number> = {}): Joint => ({ id, type, parts: [a, b2], dims });
    const pocketJ = ['l', 'r'].map((s) => j(`j-pocket-${s}`, 'screw', `pocket-${s}`, `ps-${s}`, { count: 2, length: 25 }));
    const pulleyJ = ['tl', 'bl', 'tr', 'br'].map((s) => j(`j-pulley-${s}`, 'screw', `pulley-${s}`, `ps-${s[1]}`, { count: 2, length: 20 }));
    const frameJ = ['l', 'r'].flatMap((s) => [
      j(`j-ps-cill-${s}`, 'housing', `ps-${s}`, 'cill', { depth: 6 }),
      j(`j-ps-head-${s}`, 'housing', `ps-${s}`, 'head', { depth: 6 }),
    ]);
    const liningJ = [
      j('j-ol-l', 'glue-pin', 'ol-l', 'ps-l', pin), j('j-ol-r', 'glue-pin', 'ol-r', 'ps-r', pin), j('j-ol-head', 'glue-pin', 'ol-head', 'head', pin),
      j('j-il-l', 'glue-pin', 'il-l', 'ps-l', pin), j('j-il-r', 'glue-pin', 'il-r', 'ps-r', pin), j('j-il-head', 'glue-pin', 'il-head', 'head', pin),
      j('j-bl-l', 'glue-pin', 'bl-l', 'ol-l', pin), j('j-bl-r', 'glue-pin', 'bl-r', 'ol-r', pin),
    ];
    const slipJ = ['l', 'r'].map((s) => j(`j-slip-${s}`, 'housing', `slip-${s}`, 'head', { slot: 6 }));
    const pbJ = [j('j-pb-l', 'housing', 'pb-l', 'ps-l', { groove: pbGroove }), j('j-pb-r', 'housing', 'pb-r', 'ps-r', { groove: pbGroove }), j('j-pb-head', 'housing', 'pb-head', 'head', { groove: pbGroove })];
    const cord = (stile: string, wt: string) => j(`j-cord-${wt}`, 'sash-cord', stile, wt, { cordDiameter: 7 });
    const topCordJ = [cord('ts-stile-l', 'wt-top-l'), cord('ts-stile-r', 'wt-top-r')];
    const botCordJ = [cord('bs-stile-l', 'wt-bot-l'), cord('bs-stile-r', 'wt-bot-r')];
    const sbJ = [j('j-sb-l', 'screw', 'sb-l', 'ps-l', { gauge: 6, spacing: 300 }), j('j-sb-r', 'screw', 'sb-r', 'ps-r', { gauge: 6, spacing: 300 }), j('j-sb-head', 'screw', 'sb-head', 'head', { gauge: 6, spacing: 300 })];
    const joints: Joint[] = [...tsJ, ...bsJ, ...glassJ, ...pocketJ, ...pulleyJ, ...frameJ, ...liningJ, ...slipJ, ...pbJ, ...topCordJ, ...botCordJ, ...sbJ];

    // ── Build steps ────────────────────────────────────────────────────────
    const ids = (js: Joint[]) => js.map((x) => x.id);
    const tsCorner: Vec3 = [sx0 + sw / 2, Ht - rw / 2, zTop + T / 2];
    const words = joinWording(join, { tenonLength: tl, T, postDepth: sw, railWidth: rw });
    const steps: Omit<BuildStep, 'n'>[] = [
      {
        title: 'Mark out the sash stiles', adds: ['ts-stile-l', 'ts-stile-r', 'bs-stile-l', 'bs-stile-r'], joints: [],
        dimensions: [{ from: [sx0, top.yb, zTop], to: [sx0, top.yb + hs, zTop], label: `${Math.round(hs)} sash height` }],
        tools: ['Marking gauge', 'Square', ...(isMT ? ['Mortise gauge'] : []), 'Storey rod'],
        tip: `${thickened ? `Sashes are ${T}mm thick (not ${enteredT}mm) to take ${unitT}mm units. ` : ''}${d.hornLength > 0 ? `Leave the top sash stiles ${d.hornLength}mm long at the bottom for the horns. ` : ''}Mark all four stiles together from one rod so the ${isMT ? 'mortises' : 'joints'} line up.`,
        camera: 'iso',
      },
      {
        title: isMT ? 'Cut the mortises and rails' : words.cutTitle, adds: ['ts-rail-top', 'ts-rail-meet', 'bs-rail-meet', 'bs-rail-bot'], joints: [],
        dimensions: [{ from: [sx0 + sw, top.yb, zTop], to: [sx1 - sw, top.yb, zTop], label: `${Math.round(sashW - 2 * sw)} rail shoulders${words.shoulderNote}` }],
        tools: isMT ? ['Mortise chisel', 'Tenon saw', 'Rebate plane', 'Router'] : [...words.cutTools, 'Rebate plane', 'Router'],
        tip: isMT
          ? `Tenons are a third of the thickness (${Math.round(T / 3)}mm). ${rebateTip}`
          : `${words.cutTip} ${rebateTip}`,
        camera: 'detail', focus: tsCorner,
      },
      {
        title: 'Assemble the top sash', adds: top.fixingIds, joints: ids(tsJ),
        dimensions: [{ from: [sx0, top.yb, zTop], to: [sx1, top.yb, zTop], label: `${Math.round(sashW)} sash width` }],
        tools: words.assembleTools,
        tip: words.assembleTip,
        camera: 'detail', focus: tsCorner,
      },
      {
        title: 'Assemble the bottom sash', adds: bot.fixingIds, joints: ids(bsJ),
        dimensions: [{ from: [sx0, cT, zBot], to: [sx0, cT + hs, zBot], label: `${Math.round(hs)} sash height` }],
        tools: words.assembleTools,
        camera: 'front',
      },
      {
        title: 'Glaze the sashes', adds: ['glass-top', 'glass-bot', ...top.beadIds, ...bot.beadIds], joints: ids(glassJ),
        dimensions: [{ from: [sx0 + sw - rd, cT + rw, zBot], to: [sx1 - sw + rd, cT + rw, zBot], label: `${Math.round(bot.gW)} × ${Math.round(bot.gH)} ${sealed ? `${g.buildUp.join('-')} unit` : 'glass'}` }],
        tools: !sealed ? ['Glazing sprigs', 'Linseed putty', 'Putty knife']
          : beaded ? ['Setting blocks', 'Glazing tape or low-modulus sealant', 'Mitre saw', 'Pin hammer']
          : ['Setting blocks', 'Glazing tape or low-modulus sealant', 'Unit-compatible putty', 'Putty knife'],
        tip: !sealed
          ? `Glass is cut ${clearance}mm under the rebate size. Bed it in back putty, sprig it, then front-putty.`
          : `Order two units (${glassSpec}), ${clearance}mm under the rebate size. Seat each unit on setting blocks with ${BACK_BEDDING}mm of back bedding, then ${beaded ? `pin the ${rd} × ${g.frontCover}mm glazing beads (mitred at the corners)` : 'front-putty with a putty that is safe on the edge seal (not plain linseed)'}.`,
        camera: 'front',
      },
      {
        title: 'Make the pulley stiles', adds: ['ps-l', 'ps-r', 'pocket-l', 'pocket-r'], joints: ids(pocketJ),
        dimensions: [{ from: [x0, cT, zb], to: [x0, cT, zb + D], label: `${D} pulley stile width` }],
        tools: ['Router', 'Fine saw', 'Chisel'],
        tip: 'Groove for the parting bead, then cut the pocket piece out with a fine saw so it drops back in.',
        camera: 'iso',
      },
      {
        title: 'Fit the pulleys', adds: ['pulley-tl', 'pulley-bl', 'pulley-tr', 'pulley-br'], joints: ids(pulleyJ),
        dimensions: [{ from: [x0, pulleyY, zb], to: [x0, Ht, zb], label: `${Ht - pulleyY} below the head` }],
        tools: ['Mortise chisel', 'Drill', 'Brass screws'],
        tip: 'Line each pulley up with the middle of its sash track.',
        camera: 'detail', focus: [x0, pulleyY + pulleyH / 2, zb + D / 2],
      },
      {
        title: 'Frame up: cill and head', adds: ['cill', 'head'], joints: ids(frameJ),
        dimensions: [{ from: [0, 0, 0], to: [W, 0, 0], label: `${W} overall width` }, { from: [0, 0, 0], to: [0, H, 0], label: `${H} overall height` }],
        tools: ['Sash cramps', 'Square', 'Wedges'],
        tip: `The cill is weathered ${d.cillSlope}° on the nose so water runs off.`,
        camera: 'iso',
      },
      {
        title: 'Fit the linings', adds: ['ol-l', 'ol-r', 'ol-head', 'il-l', 'il-r', 'il-head', 'bl-l', 'bl-r'], joints: ids(liningJ),
        dimensions: [{ from: [0, cT, zf], to: [0, cT, depth], label: `${depth - zf} box depth` }],
        tools: ['Pin nailer', 'Glue', 'Block plane'],
        tip: `Keep the outer linings ${d.liningLip}mm proud of the pulley stiles: that lip stops the top sash.`,
        camera: 'iso',
      },
      {
        title: 'Parting slips and parting beads', adds: ['slip-l', 'slip-r', 'pb-l', 'pb-r', 'pb-head'], joints: [...ids(slipJ), ...ids(pbJ)],
        dimensions: [{ from: [x0, Ht, zPb], to: [x1, Ht, zPb], label: `${x1 - x0} between pulley stiles` }],
        tools: ['Mallet', 'Pins'],
        tip: 'Leave the parting beads loose for now; they come out to fit the top sash.',
        camera: 'top',
      },
      {
        title: 'Hang the top sash', adds: ['wt-top-l', 'wt-top-r'], joints: ids(topCordJ),
        dimensions: [{ from: [bl, cT + 20, zb], to: [bl, cT + 20 + wlTop, zb], label: `${wlTop} weight length (${(topKg / 2).toFixed(1)} kg each)` }],
        tools: ['Sash cord', 'Mouse (weighted string)', 'Clout nails'],
        tip: 'With the top sash fully up, cut the cord so the weights hang just clear of the cill.',
        camera: 'front',
      },
      {
        title: 'Hang the bottom sash', adds: ['wt-bot-l', 'wt-bot-r'], joints: ids(botCordJ),
        dimensions: [{ from: [bl, Ht - 150 - wlBot, zb], to: [bl, Ht - 150, zb], label: `${wlBot} weight length (${(botKg / 2).toFixed(1)} kg each)` }],
        tools: ['Sash cord', 'Clout nails'],
        tip: 'With the bottom sash down, the weights should sit just below the pulleys.',
        camera: 'iso',
      },
      {
        title: 'Fit the staff beads', adds: ['sb-l', 'sb-r', 'sb-head'], joints: ids(sbJ),
        dimensions: [{ from: [x0, cT, zSb], to: [x0, Ht, zSb], label: `${Ht - cT} bead length` }],
        tools: ['Screwdriver', 'Card (for the gap)'],
        tip: 'Use a piece of card as a spacer so the bottom sash runs freely without rattling.',
        camera: 'front',
      },
    ];

    return {
      templateId: this.id,
      overall: { width: W, height: H, depth },
      parts,
      joints,
      steps: steps.map((s, i) => ({ n: i + 1, ...s })),
    };
  }
}

/** Combine part notes, skipping empty ones. */
function joinNotes(...notes: (string | undefined)[]): string | undefined {
  const s = notes.filter(Boolean).join('. ');
  return s || undefined;
}

/**
 * Mass (kg) of one sash: its timber (stiles, rails, beads) plus its glass. Only the
 * panes count for a sealed unit, not the spacer cavities.
 */
function sashMass(parts: PartInstance[], density: number, glassMm: number) {
  return (which: 'top' | 'bot') => {
    const timber = parts
      .filter((p) => p.partSpecId.startsWith(`sash-${which}`))
      .reduce((s, p) => s + (cutLength(p) * p.size.width * p.size.thickness * density) / 1e9, 0);
    const g = parts.find((p) => p.id === `glass-${which}`)!;
    return timber + (g.size.length * g.size.width * glassMm * GLASS_DENSITY) / 1e9;
  };
}

/** Sashes are made in the selected species; the colour key follows it. */
function speciesMaterial(species?: string): string {
  return woodSpeciesOptions.some((s) => s.value === species) ? (species as string) : DEFAULT_SPECIES;
}
