import { Template } from '../Template';
import { cutLength, cutListFromModel, placePart, Orientation, worldBox } from '../assembly';
import {
  AssemblyModel,
  BuildResult,
  BuildStep,
  Callout,
  Dimension,
  Feature,
  StepGuide,
  Joint,
  PartCategory,
  PartInstance,
  TemplateInput,
  Vec3,
  woodSpeciesOptions,
} from '@carpenters-mate/shared-types';
import { InputError, pickAdvanced, resolveInputs } from '../inputs';
import { buttJoin, JOIN_LABELS, joinSelect, joinWording, pickJoin } from '../joinery';
import { APART, boxDimensions, calloutOn, SUBASSEMBLIES_OUT, TOGETHER } from '../annotations';
import { beforeYouStart, CHECK, finishSteps, frameJoinGuide, guide, SAFETY } from '../guidance';
import type { JoinMethod } from '@carpenters-mate/shared-types';
import {
  BACK_BEDDING, glassOnlyThickness, glazingDescription, glazingSelect, glazingSpec, isSealedUnit,
  minSashThickness, sealedRebateWidth, unitThickness,
  BAR_FILLET, barConstruction, barPattern, barPatternSelect, cellSizes, minBarWidth,
} from '../glazing';
import type { GlazingSpec } from '../glazing';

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
/**
 * The glazing rebate for a sash of thickness `T`: depth into the edge of each
 * member, width across the thickness (from the outside face), and how much
 * smaller than the rebate-to-rebate opening the glass is cut (total, each way).
 */
function glazingRebate(d: { rebateDepth: number; clearance: number }, g: GlazingSpec, T: number) {
  return {
    rd: Math.max(d.rebateDepth, g.minRebateDepth),
    clearance: Math.max(d.clearance, g.minClearance),
    rebW: isSealedUnit(g) ? sealedRebateWidth(g) : Math.round(T / 3) + 2,
  };
}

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
    { key: 'barWidth', label: 'Glazing Bar Width', unit: 'mm', default: 22, min: 13, max: 50, advanced: true, hint: 'Face width of glazing bars: Georgian 15-22, Regency ~13. Slimline units need 30+' },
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
    barPatternSelect(),
  ];
  readonly defaults = {
    stileWidth: 44,
    railWidth: 44,
    /** Meeting rails are wider than the other rails so they seal against each other. */
    meetingRailWidth: 56,
    tenonLength: 38,
    barWidth: 22,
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
    const cutList = cutListFromModel(model);
    const glassLines = cutList.filter((p) => p.category === 'glass');
    const glass = model.parts.find((p) => p.category === 'glass')!;
    const v = resolveInputs(this.inputs, inputs);
    const d = { ...this.defaults, ...v };
    const T = Math.max(v.timberThickness, minSashThickness(g));
    const { rd, clearance, rebW } = glazingRebate(d, g, T);
    return {
      templateId: this.id,
      inputs,
      selects,
      defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) },
      cutList,
      glass: {
        height: glass.size.length, width: glass.size.width, thickness: glass.size.thickness, spec: glass.spec,
        panes: glassLines.reduce((n, l) => n + l.qty, 0),
        ...(new Set(glassLines.map((l) => `${l.length}x${l.width}`)).size > 1 ? { sizes: glassLines.map((l) => ({ name: l.name, qty: l.qty, height: l.length, width: l.width })) } : {}),
        clearance,
        rebate: { depth: rd, width: rebW },
        openings: glassLines.map((l) => ({ name: l.name, qty: l.qty, height: l.length + clearance, width: l.width + clearance })),
      },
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
    const { rd, clearance, rebW } = glazingRebate(d, g, T);
    const beaded = g.retention === 'bead';
    /** Glass/unit face, back from the sash's outside face. */
    const glassZ = g.frontCover;
    const glassSpec = glazingDescription(g);
    // ── Glazing bars ──
    const pat = barPattern(selects?.pattern);
    const bars = barConstruction(g);
    const divided = bars === 'divided';
    const barW = divided ? Math.max(d.barWidth, minBarWidth(g)) : d.barWidth;
    /** Glazing rebate (sight) depth on each edge of a divided bar. */
    const rb = (barW - BAR_FILLET) / 2;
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

      const group = isTop ? "top-sash" : "bottom-sash";
      // ── Openings between the frame members and any bars ──
      const grid = isTop ? pat.top : pat.bottom;
      const openX0 = sx0 + sw, openW = railLen;
      const openY0 = yb + lowerRailW, openH = hs - upperRailW - lowerRailW;
      const margin = grid.marginal ? Math.min(110, Math.max(70, Math.round(Math.min(openW, openH) * 0.15))) : undefined;
      const colW = cellSizes(openW, grid.cols, barW, margin);
      const rowH = cellSizes(openH, grid.rows, barW, margin);
      const smallest = Math.min(...colW, ...rowH);
      if (smallest < 60) throw new InputError(colW.some((c) => c < 60) ? 'W' : 'H', `${label} is too small for ${pat.label} glazing: panes would be ${Math.floor(smallest)} mm (needs at least 60 mm)`);
      const xs: number[] = []; // left edge of each column of openings
      colW.reduce((x, c) => { xs.push(x); return x + c + barW; }, openX0);
      const ys: number[] = []; // bottom edge of each row, from the bottom up
      rowH.reduce((y, c) => { ys.push(y); return y + c + barW; }, openY0);

      // ── Glazing bars: verticals run through, horizontals fit between them ──
      const barIds: string[] = [];
      const barJ: Joint[] = [];
      const barSpec = specNamer();
      const astragalOut = g.frontCover, astragalIn = T - g.frontCover - unitT;
      const addBar = (id: string, name: string, vertical: boolean, length: number, x: number, y: number, ends: [string, string]) => {
        const kind = vertical ? 'vertical' : 'horizontal';
        const o: Orientation = vertical ? 'YXZ' : 'XYZ';
        const out = (isTop ? -1 : 1) * E * 0.25;
        if (divided) {
          const pid = barSpec(`${spec}-bar-${vertical ? 'v' : 'h'}`, length);
          add({
            ...timber, id, partSpecId: pid, specName: `${label} ${kind} glazing bars`, name, length, width: barW, thickness: T, group,
            explode: s1, explode2: [0, 0, out * 0.4],
            features: [
              { type: 'rebate', face: 'edge-top', dims: { length, width: rebW, depth: rb }, offset: 0, note: 'Glazing rebate, outside face' },
              { type: 'rebate', face: 'edge-bottom', dims: { length, width: rebW, depth: rb }, offset: 0, note: 'Glazing rebate, outside face' },
            ],
            notes: `Ovolo or lamb's tongue moulded inside, ${BAR_FILLET} mm fillet between the rebates`,
          }, [x, y, z], o);
          barIds.push(id);
          ends.forEach((m, k) => barJ.push({ id: `j-${id}-${k === 0 ? 'a' : 'b'}`, type: 'mortise-tenon', parts: [id, m], dims: { tenonLength: 12, tenonThickness: Math.round(barW / 3) } }));
        } else {
          // astragal bars bonded to both faces of the one unit
          for (const [side, zz, th] of [['out', z, astragalOut], ['in', z + g.frontCover + unitT, astragalIn]] as const) {
            const bid = `${id}-${side}`;
            const pid = barSpec(`${spec}-bar-${vertical ? 'v' : 'h'}-${side}`, length);
            add({
              ...timber, id: bid, partSpecId: pid, specName: `${label} ${kind} astragal bars, ${side === 'out' ? 'outside' : 'inside'}`,
              name: `${name} (${side === 'out' ? 'outside' : 'inside'})`, length, width: barW, thickness: th, group,
              explode: s1, explode2: [0, 0, side === 'out' ? -Math.abs(out) : Math.abs(out)],
              notes: 'Bonded to the glass with structural glazing tape, lined up with the spacer bars inside the unit',
            }, [x, y, zz], o);
            barIds.push(bid);
            barJ.push({ id: `j-${bid}`, type: 'glazing', parts: [bid, `glass-${which}`], dims: { bonded: 1 } });
          }
        }
      };
      const vIds: string[] = [];
      for (let c = 1; c < grid.cols; c++) {
        const id = `${pre}-bar-v${c}`;
        addBar(id, `${label} vertical bar ${c}`, true, openH, xs[c] - barW, openY0, [lowerId, upperId]);
        vIds.push(id);
      }
      for (let r = 1; r < grid.rows; r++) {
        for (let c = 0; c < grid.cols; c++) {
          const left = c === 0 ? `${pre}-stile-l` : vIds[c - 1];
          const right = c === grid.cols - 1 ? `${pre}-stile-r` : vIds[c];
          addBar(`${pre}-bar-h${r}-${c + 1}`, `${label} horizontal bar ${r}, piece ${c + 1}`, false, colW[c], xs[c], ys[r] - barW, [left, right]);
        }
      }

      // ── Glass: one pane per opening (divided bars) or one unit per sash ──
      const paneIds: string[] = [];
      const glassSpecNamer = specNamer();
      const notes = !sealed ? 'Bedded in putty'
        : beaded ? `On setting blocks, ${BACK_BEDDING} mm back bedding, held by pinned glazing beads`
        : `On setting blocks, ${BACK_BEDDING} mm back bedding, fronted with unit-compatible putty`;
      const cells = divided ? grid.cols * grid.rows : 1;
      const addPane = (id: string, name: string, specName: string | undefined, x0: number, y0: number, w: number, h: number, specText: string) => {
        const pw = w - clearance, ph = h - clearance;
        add({
          id, partSpecId: glassSpecNamer(`glass-${which}`, `${pw}x${ph}`), name, ...(specName ? { specName } : {}),
          category: 'glass', material: 'glass', length: ph, width: pw, thickness: unitT, group, explode: s1,
          explode2: [0, 0, (isTop ? -1 : 1) * E * 0.35], spec: specText, notes,
        }, [x0 + clearance / 2, y0 + clearance / 2, z + glassZ], 'YXZ');
        paneIds.push(id);
      };
      if (cells === 1) {
        const specText = divided || (grid.cols === 1 && grid.rows === 1) ? glassSpec : `${glassSpec}, spacer bars to a ${grid.cols * grid.rows}-pane pattern`;
        addPane(`glass-${which}`, `${label} ${sealed ? 'sealed unit' : 'glass'}`, undefined, openX0 - rd, openY0 - rd, openW + 2 * rd, openH + 2 * rd, specText);
      } else {
        for (let r = 0; r < grid.rows; r++) {
          for (let c = 0; c < grid.cols; c++) {
            const cl = c === 0 ? rd : rb, cr = c === grid.cols - 1 ? rd : rb;
            const cb = r === 0 ? rd : rb, ct = r === grid.rows - 1 ? rd : rb;
            addPane(`glass-${which}-${r + 1}-${c + 1}`, `${label} pane, row ${grid.rows - r} col ${c + 1}`, `${label} ${sealed ? 'slimline units' : 'panes'}`,
              xs[c] - cl, ys[r] - cb, colW[c] + cl + cr, rowH[r] + cb + ct, glassSpec);
          }
        }
      }
      // each pane is glazed into every member whose rebate it sits in
      const members = [`${pre}-stile-l`, `${pre}-stile-r`, upperId, lowerId, ...(divided ? barIds : [])].map((id) => parts.find((p) => p.id === id)!);
      const paneJ: Joint[] = paneIds.flatMap((pid) => {
        const pane = parts.find((p) => p.id === pid)!;
        return members.filter((m) => overlaps(pane, m)).map((m) => ({ id: `j-${pid}-${m.id}`, type: 'glazing' as const, parts: [pid, m.id], dims: { rebateDepth: m.id.includes('-bar-') ? rb : rd } }));
      });
      const firstPane = parts.find((p) => p.id === paneIds[0])!;
      const gW = firstPane.size.width, gH = firstPane.size.length;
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
      return { yb, z, upperId, lowerId, gH, gW, fixingIds, cornerJ, beadIds, barIds, barJ, paneIds, paneJ };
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
      ...top.paneJ,
      ...bot.paneJ,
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
    const joints: Joint[] = [...tsJ, ...bsJ, ...top.barJ, ...bot.barJ, ...glassJ, ...pocketJ, ...pulleyJ, ...frameJ, ...liningJ, ...slipJ, ...pbJ, ...topCordJ, ...botCordJ, ...sbJ];

    // ── Build steps ────────────────────────────────────────────────────────
    const ids = (js: Joint[]) => js.map((x) => x.id);
    const barTip = `Glazing bars are ${barW}mm wide and stub-tenoned: verticals run through, horizontals fit between them. Scribe the inside moulding where bars meet.`;
    const nPanes = top.paneIds.length + bot.paneIds.length;
    const hasBars = top.barIds.length + bot.barIds.length > 0;
    const paneTip = !hasBars ? ''
      : divided ? `${nPanes} ${sealed ? 'slimline units' : 'panes'}, each cut to its own opening. `
      : `Order the units with spacer bars matching ${pat.label}, then bond the ${barW}mm astragal bars to both faces in line with them. `;
    const tsCorner: Vec3 = [sx0 + sw / 2, Ht - rw / 2, zTop + T / 2];
    const words = joinWording(join, { tenonLength: tl, T, postDepth: sw, railWidth: rw });
    const fg = frameJoinGuide(join, { T, postDepth: sw, railWidth: rw, tenonLength: tl, frame: 'sash' });
    const horn = d.hornLength;
    const r0 = (n: number) => Math.round(n);
    const barGuide: Partial<StepGuide> = {
      markingOut: [`Glazing bars are ${barW} mm wide. Mark their centre lines on the rails and stiles from the storey rod so every pane opening is the same size.`],
      how: [
        'Fit the vertical bars first: they run the full height between the rails, with a short stub tenon into each rail.',
        'Cut the horizontal bars into short lengths that fit between the verticals, also with stub tenons.',
        'Where bars cross, cut the moulding on the inside back at 45° (or scribe it) so the mouldings meet neatly.',
        'Dry fit the bars inside the frame before the glue-up, then glue them in at the same time as the frame.',
      ],
      mistakes: ['Bars that are not straight make the panes look uneven. Sight along each bar before gluing.'],
    };
    const glazeHow: string[] = !sealed
      ? [
        `Measure each opening from rebate to rebate and have the glass cut ${clearance} mm smaller each way, so there is room for putty all round.`,
        'Prime the rebates (bare wood soaks the oil out of putty and it cracks).',
        'Knead the putty until soft, then press a 3 mm bed of it all round the rebate (the back putty).',
        'Press the glass in by its edges, never the middle, until the putty squeezes out to about 2 mm behind it.',
        'Push glazing sprigs into the rebate about every 200 mm to hold the glass.',
        'Press more putty into the rebate in front of the glass and draw a putty knife along it at an angle, to make a neat bevel that stops just short of the sight line.',
        'Trim off the back putty that squeezed out inside. Leave the putty two to three weeks to skin before painting, and paint 2 mm onto the glass to seal it.',
      ]
      : [
        `Measure each opening rebate to rebate and order ${nPanes > 2 ? 'the units' : 'two units'} (${glassSpec}) ${clearance} mm smaller each way.`,
        'Seal or prime the rebates and let them dry.',
        'Put two setting blocks in the bottom rebate, about a quarter of the way in from each corner, so the unit never sits on the timber.',
        `Run glazing tape, or a ${BACK_BEDDING} mm bead of low-modulus glazing sealant, round the back of the rebate.`,
        'Lift the unit in, sit it on the blocks, and press it back against the tape by its edges.',
        beaded
          ? `Cut the ${rd} × ${g.frontCover} mm glazing beads with mitred corners and pin them every 150 mm, angling the pins away from the glass. Do not glue the beads, so the unit can be replaced one day.`
          : 'Front-putty with a putty made for sealed units (ordinary linseed putty attacks the edge seal), shaped with a putty knife as for single glass.',
      ];
    const steps: Omit<BuildStep, 'n'>[] = [
      {
        title: 'Mark out the sash stiles', adds: ['ts-stile-l', 'ts-stile-r', 'bs-stile-l', 'bs-stile-r'], joints: [],
        dimensions: [{ from: [sx0, top.yb, zTop], to: [sx0, top.yb + hs, zTop], label: `${Math.round(hs)} sash height` }],
        tools: ['Marking gauge', 'Square', ...(isMT ? ['Mortise gauge'] : []), 'Storey rod'],
        tip: `${thickened ? `Sashes are ${T}mm thick (not ${enteredT}mm) to take ${unitT}mm units. ` : ''}${d.hornLength > 0 ? `Leave the top sash stiles ${d.hornLength}mm long at the bottom for the horns. ` : ''}Mark all four stiles together from one rod so the ${isMT ? 'mortises' : 'joints'} line up.`,
        camera: 'iso',
        guide: guide(
          'The two sashes slide past each other and their meeting rails must line up exactly when the window is shut. Marking all four stiles together from one storey rod is how you make sure of that.',
          {
            markingOut: [
              `Plane the four stiles straight and square to ${sw} × ${T} mm${thickened ? ` (thicker than the ${enteredT} mm you entered, to take ${unitT} mm sealed units)` : ''}.`,
              `Make a storey rod: a straight batten a little longer than ${r0(hs + horn)} mm. Mark on it the sash height (${r0(hs)} mm), the top rail (${rw} mm), the meeting rail (${mrW} mm) and the bottom rail (${rw} mm).`,
              horn > 0
                ? `Cut the top sash stiles ${r0(hs + horn)} mm long: the extra ${horn} mm below the meeting rail makes the horns. Leave the bottom sash stiles about 25 mm long at each end, to stop the ends splitting while you cut the joints.`
                : 'Leave all four stiles about 25 mm long at each end, to stop the ends splitting while you cut the joints. Trim them off after the glue-up.',
              'Mark the face side and face edge of each stile. On a sash the face side is the outside, and the face edge faces the glass.',
              'Clamp all four together, face edges up and bottoms level, and square the rail positions across from the rod.',
            ],
            how: ['Number the stiles (top sash left and right, bottom sash left and right) and mark which end is the top.'],
            checks: ['Lay the rod against each stile in turn: every mark should line up.'],
            safety: [],
            mistakes: [
              'Measuring each stile separately with a tape: the meeting rails will not line up when the window is shut.',
              'Forgetting to allow for the horns on the top sash, so the stiles are too short.',
            ],
          },
        ),
      },
      {
        title: isMT ? 'Cut the mortises and rails' : words.cutTitle, adds: ['ts-rail-top', 'ts-rail-meet', 'bs-rail-meet', 'bs-rail-bot'], joints: [],
        dimensions: [{ from: [sx0 + sw, top.yb, zTop], to: [sx1 - sw, top.yb, zTop], label: `${Math.round(sashW - 2 * sw)} rail shoulders${words.shoulderNote}` }],
        tools: isMT ? ['Mortise chisel', 'Tenon saw', 'Rebate plane', 'Router'] : [...words.cutTools, 'Rebate plane', 'Router'],
        tip: isMT
          ? `Tenons are a third of the thickness (${Math.round(T / 3)}mm). ${rebateTip}`
          : `${words.cutTip} ${rebateTip}`,
        camera: 'detail', focus: tsCorner,
        guide: guide(
          'These joints have to hold the weight of the glass for a century while the sash is pulled up and down. The glazing rebate, the step the glass sits in, is far easier to cut now than after assembly.',
          {
            markingOut: [
              `Cut the rails to ${r0(sashW - 2 * sw)} mm between the shoulders${isMT ? `, plus a ${tl} mm tenon at each end` : ''}. The top and bottom rails are ${rw} mm wide; the meeting rails are wider, ${mrW} mm, so they meet and seal when the window is shut.`,
              `Gauge the glazing rebate on the back inside edge of every stile and rail: ${rebW} mm in from the back face and ${rd} mm deep.`,
            ],
          },
          fg.cut,
          {
            how: [
              `Cut the rebates with a rebate plane or a router with a rebate cutter, in two or three passes. On the stiles, run the rebate only between the rails${horn > 0 ? ', not into the horns' : ''}.`,
              `Where a rail meets a stile, the stile's rebate leaves a gap. Cut each rail with long-and-short shoulders: the shoulder on the rebate side is ${rd} mm longer, so it reaches into the stile's rebate and the joint closes on both faces.`,
            ],
            safety: [SAFETY.router],
            mistakes: ['Cutting the rebate on the wrong face. Put all four pieces of each sash together on the bench and mark the rebate side before you cut.'],
          },
        ),
      },
      {
        title: 'Assemble the top sash', adds: [...top.fixingIds, ...(divided ? top.barIds : [])], joints: [...ids(tsJ), ...(divided ? ids(top.barJ) : [])],
        dimensions: [{ from: [sx0, top.yb, zTop], to: [sx1, top.yb, zTop], label: `${Math.round(sashW)} sash width` }],
        tools: words.assembleTools,
        tip: `${words.assembleTip}${divided && top.barIds.length ? ` ${barTip}` : ''}`,
        camera: 'detail', focus: tsCorner,
        guide: guide(
          'A square, flat sash slides freely. One that is out of square or twisted sticks in the frame and lets in draughts, so take your time over this glue-up.',
          ...(divided && top.barIds.length ? [barGuide] : []),
          fg.assemble,
          { checks: [`The finished sash should be ${r0(sashW)} × ${r0(hs)} mm.`] },
        ),
      },
      {
        title: 'Assemble the bottom sash', adds: [...bot.fixingIds, ...(divided ? bot.barIds : [])], joints: [...ids(bsJ), ...(divided ? ids(bot.barJ) : [])],
        dimensions: [{ from: [sx0, cT, zBot], to: [sx0, cT + hs, zBot], label: `${Math.round(hs)} sash height` }],
        tools: words.assembleTools,
        ...(divided && bot.barIds.length ? { tip: barTip } : {}),
        camera: 'front',
        guide: guide(
          'The bottom sash is made exactly like the top one, but without horns. Its meeting rail sits at the top.',
          ...(divided && bot.barIds.length ? [barGuide] : []),
          fg.assemble,
          {
            how: [horn > 0 ? 'Once the glue is dry, saw the waste off the ends of the stiles flush with the rails. Shape the top sash horns now too, with a saw and spokeshave.' : 'Once the glue is dry, saw the waste off the ends of all the stiles flush with the rails.'],
            checks: ['Hold the two sashes together, meeting rail to meeting rail: they should be the same width and line up.'],
          },
        ),
      },
      {
        title: 'Glaze the sashes', adds: [...top.paneIds, ...bot.paneIds, ...top.beadIds, ...bot.beadIds, ...(divided ? [] : [...top.barIds, ...bot.barIds])],
        joints: [...ids(glassJ), ...(divided ? [] : [...ids(top.barJ), ...ids(bot.barJ)])],
        dimensions: [{ from: [sx0 + sw - rd, cT + rw, zBot], to: [sx1 - sw + rd, cT + rw, zBot], label: `${Math.round(bot.gW)} × ${Math.round(bot.gH)} ${sealed ? `${g.buildUp.join('-')} unit` : 'glass'}` }],
        tools: !sealed ? ['Glazing sprigs', 'Linseed putty', 'Putty knife']
          : beaded ? ['Setting blocks', 'Glazing tape or low-modulus sealant', 'Mitre saw', 'Pin hammer']
          : ['Setting blocks', 'Glazing tape or low-modulus sealant', 'Unit-compatible putty', 'Putty knife'],
        tip: paneTip + (!sealed
          ? `Glass is cut ${clearance}mm under the rebate size. Bed it in back putty, sprig it, then front-putty.`
          : `Order ${nPanes > 2 ? 'the' : 'two'} units (${glassSpec}), ${clearance}mm under the rebate size. Seat each unit on setting blocks with ${BACK_BEDDING}mm of back bedding, then ${beaded ? `pin the ${rd} × ${g.frontCover}mm glazing beads (mitred at the corners)` : 'front-putty with a putty that is safe on the edge seal (not plain linseed)'}.`),
        camera: 'front',
        guide: guide(
          sealed
            ? 'A sealed unit is two or three panes with a sealed gap between them. It must sit on blocks, cushioned all round, and never be in contact with anything that attacks its edge seal, or it will mist up inside.'
            : 'Glass is bedded in putty so it is cushioned and weathertight. Done well, putty lasts decades.',
          {
            how: [
              ...(hasBars && divided ? [`Each opening between the bars takes its own ${sealed ? 'slim unit' : 'pane'}: ${nPanes} in all. Measure each one separately.`] : []),
              ...glazeHow,
              ...(hasBars && !divided ? [
                `Order the units with internal spacer bars to the ${pat.label} pattern, so a bar shows inside the gap behind every astragal bar.`,
                `Cut the ${barW} mm astragal bars to fit, and bond them to the outside and inside faces of the glass with the double-sided glazing tape made for them, exactly in line with the spacer bars inside the unit.`,
              ] : []),
            ],
            checks: [
              'Look at each pane from outside and inside: the putty or beads should be neat and the same width all round, and no bedding should be visible.',
              ...(hasBars && !divided ? ['From an angle, the astragal bars should hide the spacer bars inside the unit.'] : []),
            ],
            safety: [SAFETY.glass],
            mistakes: [
              'Pressing the glass in the middle: it cracks. Press at the edges.',
              'Cutting the glass to the exact rebate size: it will not go in, or it cracks as the timber moves.',
              ...(sealed ? ['Using ordinary linseed putty against a sealed unit: it softens the edge seal and the unit mists up within a few years.'] : ['Painting the putty before it has skinned: the paint wrinkles.']),
            ],
          },
        ),
      },
      {
        title: 'Make the pulley stiles', adds: ['ps-l', 'ps-r', 'pocket-l', 'pocket-r'], joints: ids(pocketJ),
        dimensions: [{ from: [x0, cT, zb], to: [x0, cT, zb + D], label: `${D} pulley stile width` }],
        tools: ['Router', 'Fine saw', 'Chisel'],
        tip: 'Groove for the parting bead, then cut the pocket piece out with a fine saw so it drops back in.',
        camera: 'iso',
        guide: guide(
          'The pulley stiles are the inside faces of the box that the sashes slide against. They hold the pulleys and parting bead, and the pocket piece is a removable panel so you can reach the weights inside, now and whenever a cord breaks.',
          {
            markingOut: [
              `Cut the two pulley stiles ${r0(psLen)} mm long, ${D} mm wide and ${ps} mm thick. They are a mirrored pair: mark L and R and the outside edge of each.`,
              `Gauge the parting bead groove ${r0(zPb - zb)} mm in from the outside edge: ${pbT} mm wide and ${pbGroove} mm deep. It separates the two sash tracks.`,
              `Mark the pocket on the inside half (behind the groove), ${r0(pocketLen)} mm long, starting 150 mm above the bottom.`,
            ],
            how: [
              `Rout the groove in two passes, running the router fence against the outside edge on both stiles.`,
              'Drill a small hole just inside each corner of the pocket so a fine saw can start.',
              'Saw the top and bottom ends of the pocket at a slight bevel (sloping down towards the inside of the box), so the piece sits back in its hole and cannot fall through.',
              'Saw or split the long sides along the grain, and lift the pocket piece out.',
              'Put it back and fix it with two 25 mm screws, so it can come out again.',
            ],
            checks: ['The pocket piece should sit flush and not rock. The parting bead groove should be the same distance from the outside edge on both stiles.'],
            safety: [SAFETY.router, SAFETY.saw],
            mistakes: [
              'Making two identical stiles instead of a mirrored pair: one ends up with its groove and pocket facing the wrong way.',
              'Cutting the pocket ends square: the piece falls into the box.',
            ],
          },
        ),
      },
      {
        title: 'Fit the pulleys', adds: ['pulley-tl', 'pulley-bl', 'pulley-tr', 'pulley-br'], joints: ids(pulleyJ),
        dimensions: [{ from: [x0, pulleyY, zb], to: [x0, Ht, zb], label: `${Ht - pulleyY} below the head` }],
        tools: ['Mortise chisel', 'Drill', 'Brass screws'],
        tip: 'Line each pulley up with the middle of its sash track.',
        camera: 'detail', focus: [x0, pulleyY + pulleyH / 2, zb + D / 2],
        guide: guide(
          'Each sash hangs on two cords that run over these pulleys to the weights. A pulley in line with the middle of its sash keeps the cord running straight and the sash sliding evenly.',
          {
            markingOut: [
              `Mark two pulley positions near the top of each pulley stile, ${Ht - pulleyY} mm below the head line.`,
              `Centre one on the outer (top sash) track, ${r0(trackTop - zb)} mm in from the outside edge, and one on the inner (bottom sash) track, ${r0(trackBot - zb)} mm in.`,
              `Draw round the pulley case (about ${pulleyH} × ${pulleyW} mm), and round its face plate.`,
            ],
            how: [
              `Drill out most of the case mortise with a ${pulleyW - 2} mm bit, then chop it square with a chisel, ${pulleyDepth} mm deep.`,
              'Chop a shallow recess for the face plate so it sits flush.',
              'Push the pulley in and fix it with two brass screws.',
            ],
            checks: ['The face plate should be flush with the stile, and the wheel should spin freely.'],
            safety: [SAFETY.chisel, SAFETY.drill],
            mistakes: ['Pulleys set proud of the stile: the sash catches on them. Recess the face plate flush.'],
          },
        ),
      },
      {
        title: 'Frame up: cill and head', adds: ['cill', 'head'], joints: ids(frameJ),
        dimensions: [{ from: [0, 0, 0], to: [W, 0, 0], label: `${W} overall width` }, { from: [0, 0, 0], to: [0, H, 0], label: `${H} overall height` }],
        tools: ['Sash cramps', 'Square', 'Wedges'],
        tip: `The cill is weathered ${d.cillSlope}° on the nose so water runs off.`,
        camera: 'iso',
        guide: guide(
          'The cill and head join the two pulley stiles into the window frame. The cill is the bottom and slopes outward so rain runs away instead of into the wall.',
          {
            markingOut: [
              `Mark the cill to ${W} mm long and the head to ${W - 2 * bl} mm.`,
              `Mark a ${d.cillSlope}° slope (weathering) across the top of the cill nose, the part that projects ${zf} mm in front of the frame.`,
              'Mark where each pulley stile meets the cill and head, and a 6 mm deep housing (a shallow trench) the width and thickness of the pulley stile at each.',
            ],
            how: [
              'Saw or plane the weathering on the cill, and run a drip groove underneath the nose (a small groove that makes water drip off instead of running back to the wall).',
              'Cut the housings with a saw and chisel or a router.',
              'Glue the pulley stile ends into the housings, cramp the frame, and fix through the cill and head into the stile ends with wedges or screws.',
            ],
            checks: [CHECK.diagonals('the frame'), `Overall size: ${W} × ${H} mm.`, 'The pulley stiles should be parallel: measure the opening width at the top, middle and bottom.'],
            safety: [SAFETY.saw, SAFETY.heavy],
            mistakes: ['Cutting the cill slope the wrong way, towards the room. It should fall to the outside.'],
          },
        ),
      },
      {
        title: 'Fit the linings', adds: ['ol-l', 'ol-r', 'ol-head', 'il-l', 'il-r', 'il-head', 'bl-l', 'bl-r'], joints: ids(liningJ),
        dimensions: [{ from: [0, cT, zf], to: [0, cT, depth], label: `${depth - zf} box depth` }],
        tools: ['Pin nailer', 'Glue', 'Block plane'],
        tip: `Keep the outer linings ${d.liningLip}mm proud of the pulley stiles: that lip stops the top sash.`,
        camera: 'iso',
        guide: guide(
          'The linings make the hollow box that the weights hang in. The outer linings stand a little proud of the pulley stiles to form a stop that the top sash closes against.',
          {
            how: [
              `Glue and pin the outer linings to the outside edges of the pulley stiles and head, standing ${d.liningLip} mm proud of the inside face.`,
              'Glue and pin the inner linings to the inside edges, flush with the pulley stile faces.',
              'Pin the back linings across the back edges of the inner and outer linings to close each box.',
              'Pins about every 150 mm. Wipe off any squeeze-out inside the box.',
            ],
            checks: [`Box depth from the outer to the inner lining: ${depth - zf} mm. The ${d.liningLip} mm lip should be even all the way up both sides.`],
            safety: [SAFETY.nailer],
            mistakes: ['Pins that go through into the weight box and catch the cords. Keep them angled into the solid edge.'],
          },
        ),
      },
      {
        title: 'Parting slips and parting beads', adds: ['slip-l', 'slip-r', 'pb-l', 'pb-r', 'pb-head'], joints: [...ids(slipJ), ...ids(pbJ)],
        dimensions: [{ from: [x0, Ht, zPb], to: [x1, Ht, zPb], label: `${x1 - x0} between pulley stiles` }],
        tools: ['Mallet', 'Pins'],
        tip: 'Leave the parting beads loose for now; they come out to fit the top sash.',
        camera: 'top',
        guide: guide(
          'The parting slip hangs inside each box and keeps the two weights apart so they do not clash. The parting beads stand out of their grooves and keep the two sashes apart.',
          {
            how: [
              'Cut a slot in the head above the middle of each weight box, push the parting slip down through it, and wedge or pin it at the top so it hangs between where the two weights will run.',
              `Cut the parting beads ${pbW} × ${pbT} mm and press them into their grooves: ${pbGroove} mm sits in the groove. Cut the head bead to fit between the side beads.`,
              'Do not glue or pin them yet. They come out to fit the top sash.',
            ],
            checks: ['Each parting bead should press in by hand and stay put.'],
            safety: [],
            mistakes: ['Fixing the parting beads now: you cannot get the top sash in.'],
          },
        ),
      },
      {
        title: 'Hang the top sash', adds: ['wt-top-l', 'wt-top-r'], joints: ids(topCordJ),
        dimensions: [{ from: [bl, cT + 20, zb], to: [bl, cT + 20 + wlTop, zb], label: `${wlTop} weight length (${(topKg / 2).toFixed(1)} kg each)` }],
        tools: ['Sash cord', 'Mouse (weighted string)', 'Clout nails'],
        tip: 'With the top sash fully up, cut the cord so the weights hang just clear of the cill.',
        camera: 'front',
        guide: guide(
          `Each sash is balanced by two weights, each half its weight (about ${(topKg / 2).toFixed(1)} kg for the top sash). Balanced, the sash stays wherever you leave it.`,
          {
            markingOut: ['If the sash stiles do not already have one, rout a groove about 8 mm wide down the outside edge of each stile, from the top to about two thirds of the way down, for the cord to lie in.'],
            how: [
              'Weigh the glazed top sash on bathroom scales and get two weights that together match it. The app\'s figure is an estimate.',
              'Take out the parting beads and open the pocket pieces.',
              'Tie a mouse (a small weight on a string) to the end of the cord, feed it over the outer pulley and let it drop down the box. Fish it out through the pocket and pull the cord through.',
              'Tie the cord to the weight with a figure-of-eight knot through its eye and put the weight into the outside half of the box (in front of the parting slip). Do both sides.',
              'Rest the sash on the cill, pull each weight right up to its pulley, then let it down about 50 mm and nail the cord in the stile groove with three or four clout nails in the top 150 mm only. Cut off the spare cord.',
              'Slide the sash up into its track and check it, then refit the parting beads.',
            ],
            checks: [
              'Raised fully, the sash should close against the head and the weights should hang just clear of the bottom of the box.',
              'Let go anywhere: the sash should stay put. If it creeps, the weights are wrong.',
            ],
            safety: [SAFETY.weights, SAFETY.ladder],
            mistakes: [
              'Cord too long: the weights hit the bottom before the sash is fully up, and it drops.',
              'Nailing the cord right to the top of the stile: it rubs on the pulley. Stop the nails 150 mm down.',
            ],
          },
        ),
      },
      {
        title: 'Hang the bottom sash', adds: ['wt-bot-l', 'wt-bot-r'], joints: ids(botCordJ),
        dimensions: [{ from: [bl, Ht - 150 - wlBot, zb], to: [bl, Ht - 150, zb], label: `${wlBot} weight length (${(botKg / 2).toFixed(1)} kg each)` }],
        tools: ['Sash cord', 'Clout nails'],
        tip: 'With the bottom sash down, the weights should sit just below the pulleys.',
        camera: 'iso',
        guide: guide(
          `The bottom sash hangs the same way on the inner pulleys and its own pair of weights (about ${(botKg / 2).toFixed(1)} kg each).`,
          {
            how: [
              'Feed the cords over the inner pulleys and tie the weights on as before, in the inside half of the box (behind the parting slip).',
              'Sit the bottom sash on the cill (fully closed), pull each weight up until it is about 50 mm below its pulley, and nail the cords in the stile grooves.',
              'Screw the pocket pieces back in.',
            ],
            checks: [
              'With the sash closed, the weights should hang just below the pulleys; with it fully open they should be just clear of the bottom.',
              'Both sashes should slide up and down without sticking and stay where you leave them.',
            ],
            safety: [SAFETY.weights],
            mistakes: ['Putting the bottom sash weights on the wrong side of the parting slip, where they clash with the top sash weights.'],
          },
        ),
      },
      {
        title: 'Fit the staff beads', adds: ['sb-l', 'sb-r', 'sb-head'], joints: ids(sbJ),
        dimensions: [{ from: [x0, cT, zSb], to: [x0, Ht, zSb], label: `${Ht - cT} bead length` }],
        tools: ['Screwdriver', 'Card (for the gap)'],
        tip: 'Use a piece of card as a spacer so the bottom sash runs freely without rattling.',
        camera: 'front',
        guide: guide(
          'The staff beads hold the bottom sash in its track on the room side. They are screwed, not nailed, so you can take them off to get at the sashes.',
          {
            markingOut: [`Cut the side beads ${Ht - cT} mm long and the head bead to fit between them, ${sbW} × ${sbT} mm. Mitre or scribe the corners.`],
            how: [
              'Hold each bead against the bottom sash with a piece of card between them as a spacer.',
              'Screw it to the pulley stile about every 300 mm, with the screws in slotted holes or just snug, so you can adjust it.',
              'Take the card out and slide the sash up and down.',
            ],
            checks: ['The sash should slide freely without rattling. If it rattles, move the bead in a little; if it sticks, move it out.'],
            safety: [],
            mistakes: ['Fixing the beads tight against the sash with no gap: once painted, the sash sticks.'],
          },
        ),
      },
    ];

    // ── Measurements and labels for the viewer ─────────────────────────────
    const byId = (id: string) => parts.find((p) => p.id === id)!;
    const gap = Math.round(Math.max(W, H) * 0.06);
    const tsY0 = top.yb, bsY0 = bot.yb;
    const dimensions: Dimension[] = [
      // with the window together: the overall sizes and the opening
      // (width and height on the face of the outer linings; the depth includes the cill nose)
      ...boxDimensions([0, 0, zf], [W, H, zf], { gap, range: TOGETHER, names: { width: 'overall width', height: 'overall height' } }),
      { from: [W, 0, 0], to: [W, 0, depth], offset: [gap, 0, 0], label: `${depth} overall depth`, range: TOGETHER },
      { from: [x0, Ht, zf], to: [x1, Ht, zf], offset: [0, -gap * 0.9, 0], label: `${x1 - x0} between pulley stiles`, range: TOGETHER },
      // sashes out of the frame: each sash's size, and the box depth
      { from: [sx0, tsY0 + hs, zTop], to: [sx1, tsY0 + hs, zTop], offset: [0, gap * 0.6, 0], label: `${r0(sashW)} sash width`, partId: top.upperId, range: SUBASSEMBLIES_OUT },
      { from: [sx0, tsY0, zTop], to: [sx0, tsY0 + hs, zTop], offset: [-gap * 0.6, 0, 0], label: `${r0(hs)} top sash`, partId: 'ts-stile-l', range: SUBASSEMBLIES_OUT },
      { from: [sx1, bsY0, zBot + T], to: [sx1, bsY0 + hs, zBot + T], offset: [gap * 0.6, 0, 0], label: `${r0(hs)} bottom sash`, partId: 'bs-stile-r', range: SUBASSEMBLIES_OUT },
      { from: [x1, cT, zb], to: [x1, cT, zb + D], offset: [0, -gap * 0.5, 0], label: `${D} pulley stile width`, partId: 'ps-r', range: SUBASSEMBLIES_OUT },
      // everything apart: tenons and weights
      ...(isMT ? [{ from: [sx0 + sw - tl, Ht, zTop], to: [sx0 + sw, Ht, zTop], offset: [0, gap * 0.5, 0], label: `${tl} tenon`, partId: top.upperId, range: APART } as Dimension] : []),
      { from: [bl + 4, cT + 20, zb], to: [bl + 4, cT + 20 + wlTop, zb], offset: [-gap * 0.5, 0, 0], label: `${wlTop} weight`, partId: 'wt-top-l', range: APART },
    ];
    const sashLabel = (kg: number) => `${r0(sashW)} × ${r0(hs)} × ${T}, about ${kg.toFixed(1)} kg glazed`;
    const middlePane = (ids: string[]) => byId(ids[Math.floor(ids.length / 2)]);
    const callouts: Callout[] = [
      // together, as seen from outside
      calloutOn(byId('cill'), 'Cill', { at: [0.8, 1, 0.3], detail: `${cT} mm thick, weathered ${d.cillSlope}° to shed water`, range: TOGETHER }),
      calloutOn(byId('ol-r'), 'Outer lining', { at: [0.5, 0.7, 0], detail: `Stands ${d.liningLip} mm proud to stop the top sash`, range: TOGETHER }),
      calloutOn(byId(top.lowerId), 'Meeting rails', { at: [0.3, 0.5, 0], detail: `${mrW} mm wide, meet when both sashes close`, range: TOGETHER }),
      ...(horn > 0 ? [{ id: 'c-horn', at: [sx1 - sw / 2, tsY0 - horn / 2, zTop] as Vec3, label: 'Horn', detail: `${horn} mm, runs past the meeting rail`, partId: 'ts-stile-r', range: TOGETHER }] : []),
      calloutOn(middlePane(bot.paneIds), sealed ? 'Sealed unit' : 'Glass', { at: [0.5, 0.5, 0], detail: `${r0(bot.gW)} × ${r0(bot.gH)}, ${glassSpec}`, range: TOGETHER }),
      // sashes out: the box frame and its beads
      calloutOn(byId('ts-stile-l'), 'Top sash', { at: [0, 0.75, 0], detail: sashLabel(topKg), range: SUBASSEMBLIES_OUT }),
      calloutOn(byId('bs-stile-l'), 'Bottom sash', { at: [0.5, 0.6, 0], detail: sashLabel(botKg), range: SUBASSEMBLIES_OUT }),
      calloutOn(byId('pulley-tr'), 'Sash pulley', { at: [0, 0.5, 0.5], detail: '2" axle pulley, one per cord', range: SUBASSEMBLIES_OUT }),
      calloutOn(byId('pb-r'), 'Parting bead', { at: [0, 0.45, 0.5], detail: `${pbW} × ${pbT}, sits in an ${pbGroove} mm groove`, range: SUBASSEMBLIES_OUT }),
      calloutOn(byId('pocket-r'), 'Pocket piece', { at: [0, 0.5, 0.5], detail: 'Unscrews to get the weights in', range: SUBASSEMBLIES_OUT }),
      // apart: the joints and the weights
      {
        id: 'c-corner', at: isMT ? [sx0 + sw - tl / 2, Ht - rw / 2, zTop + T / 2] : [sx0 + sw, Ht - rw / 2, zTop + T / 2], partId: top.upperId, range: APART,
        label: isMT ? 'Mortise and tenon' : `${JOIN_LABELS[join]} corner`,
        detail: isMT ? `${tl} long × ${Math.round(T / 3)} thick, haunched into the stile` : 'Rail cut to shoulder length, butt joined to the stile',
      },
      calloutOn(byId('wt-top-l'), 'Sash weights', { at: [1, 0.6, 0], detail: `${(topKg / 2).toFixed(1)} kg each (top sash), ${(botKg / 2).toFixed(1)} kg (bottom)`, range: APART }),
      calloutOn(byId('slip-r'), 'Parting slip', { at: [1, 0.5, 0.5], detail: 'Keeps the two weights apart', range: APART }),
    ];

    return {
      templateId: this.id,
      overall: { width: W, height: H, depth },
      parts,
      joints,
      annotations: { dimensions, callouts },
      steps: finishSteps(this.id, steps),
      beforeYouStart: beforeYouStart([
        'A box sash is an advanced project. If you are replacing a window, measure the old one carefully and keep it until the new one is in: it is your best reference.',
        'Order the glass only after the sashes are made, measured from the actual rebates. Order the weights after weighing each glazed sash.',
        'Use well-seasoned, straight-grained timber for the sashes. Softwood sashes need to be primed on every face, including the joints, before glazing.',
      ]),
    };
  }
}

/** True when two parts' boxes share some volume. */
function overlaps(a: PartInstance, b: PartInstance): boolean {
  const A = worldBox(a), B = worldBox(b);
  return [0, 1, 2].every((i) => Math.min(A.max[i], B.max[i]) - Math.max(A.min[i], B.min[i]) > 0.01);
}

/**
 * Cut-list ids for parts that share a base but may differ in size: the first
 * size gets the base id, later sizes `base-2`, `base-3`...
 */
function specNamer() {
  const seen = new Map<string, string>();
  const count = new Map<string, number>();
  return (base: string, size: number | string): string => {
    const key = `${base}|${size}`;
    if (!seen.has(key)) {
      const n = (count.get(base) ?? 0) + 1;
      count.set(base, n);
      seen.set(key, n === 1 ? base : `${base}-${n}`);
    }
    return seen.get(key)!;
  };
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
    const glass = parts
      .filter((p) => p.category === 'glass' && p.partSpecId.startsWith(`glass-${which}`))
      .reduce((s, p) => s + (p.size.length * p.size.width * glassMm * GLASS_DENSITY) / 1e9, 0);
    return timber + glass;
  };
}

/** Sashes are made in the selected species; the colour key follows it. */
function speciesMaterial(species?: string): string {
  return woodSpeciesOptions.some((s) => s.value === species) ? (species as string) : DEFAULT_SPECIES;
}
