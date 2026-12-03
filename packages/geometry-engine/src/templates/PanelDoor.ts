import { Template } from '../Template';
import { panelDoorAnnotations } from '../modelAnnotations';
import { cutListFromModel, placePart, worldBox } from '../assembly';
import {
  AssemblyModel,
  BuildResult,
  BuildStep,
  Joint,
  PartInstance,
  TemplateInput,
  Vec3,
  woodSpeciesOptions,
} from '@carpenters-mate/shared-types';
import { InputError, pickAdvanced, resolveInputs } from '../inputs';
import { beforeYouStart, finishSteps, frameJoinGuide, guide, SAFETY } from '../guidance';
import { featureAt, joinCorner, joinSelect, joinWording, pickJoin } from '../joinery';
import type { JoinMethod } from '@carpenters-mate/shared-types';

/** Pocket screws would show on a door, so they are not offered. */
const DOOR_JOINS: JoinMethod[] = ['mortise-tenon', 'dowel', 'screw'];
const PANEL_LAYOUTS = ['1', '2', '4', '6'] as const;
type PanelLayout = (typeof PANEL_LAYOUTS)[number];

/**
 * Traditional framed door with panels floating in grooves.
 *
 * Layout (x right, y up, z front to back; origin bottom-left-front):
 *  - Two full-height stiles; rails between them: bottom, lock (2, 4 and 6
 *    panels), frieze (6 panels) and top.
 *  - 4 and 6-panel doors have a muntin (centre bar) in every row, between
 *    the rails above and below it.
 *  - Every inside edge is grooved; each panel sits in the grooves with a
 *    little clearance all round so it can move with the seasons.
 *  - Rails join the stiles with the chosen method; with mortise and tenon the
 *    tenons go right through the stiles and are wedged. Muntins are stub
 *    tenoned into the rails, or dowelled for the butt-joint methods.
 *
 * The cut list is derived from the 3D model so the two can never disagree.
 */
export class PanelDoor implements Template {
  readonly id = 'panel-door';
  readonly name = 'Panel Door';
  readonly description = 'Traditional framed door with 1, 2, 4 or 6 raised-and-fielded panels';
  readonly inputs: TemplateInput[] = [
    { key: 'H', label: 'Height', unit: 'mm', default: 1981, min: 1200, max: 2500 },
    { key: 'W', label: 'Width', unit: 'mm', default: 762, min: 400, max: 1200 },
    { key: 'D', label: 'Thickness', unit: 'mm', default: 35, min: 30, max: 60 },
    // ── Advanced ──
    { key: 'stileWidth', label: 'Stile Width', unit: 'mm', default: 95, min: 60, max: 150, advanced: true },
    { key: 'topRailWidth', label: 'Top Rail Width', unit: 'mm', default: 95, min: 60, max: 200, advanced: true },
    { key: 'lockRailWidth', label: 'Lock Rail Width', unit: 'mm', default: 195, min: 95, max: 300, advanced: true, hint: 'Middle rail on 2, 4 and 6-panel doors' },
    { key: 'lockRailHeight', label: 'Lock Rail Height', unit: 'mm', default: 1000, min: 500, max: 1500, advanced: true, hint: 'Floor to the centre of the lock rail' },
    { key: 'friezeRailWidth', label: 'Frieze Rail Width', unit: 'mm', default: 95, min: 60, max: 200, advanced: true, hint: 'Upper middle rail on 6-panel doors' },
    { key: 'bottomRailWidth', label: 'Bottom Rail Width', unit: 'mm', default: 195, min: 95, max: 300, advanced: true },
    { key: 'muntinWidth', label: 'Muntin Width', unit: 'mm', default: 95, min: 50, max: 150, advanced: true, hint: 'Centre bar on 4 and 6-panel doors' },
    { key: 'panelThickness', label: 'Panel Thickness', unit: 'mm', default: 12, min: 6, max: 30, advanced: true, hint: 'At the edge, where it sits in the groove' },
    { key: 'grooveDepth', label: 'Groove Depth', unit: 'mm', default: 12, min: 6, max: 25, advanced: true },
    { key: 'panelClearance', label: 'Panel Clearance', unit: 'mm', default: 2, min: 0, max: 6, advanced: true, hint: 'Room to move at each panel edge' },
    { key: 'tenonLength', label: 'Tenon Length', unit: 'mm', default: 0, min: 0, max: 150, advanced: true, hint: 'Mortise & tenon only; 0 = through the stile, wedged' },
  ];
  readonly selects = [
    { key: 'panels', label: 'Panels', options: PANEL_LAYOUTS.map((v) => ({ value: v, label: `${v} panel${v === '1' ? '' : 's'}` })), default: '4' },
    joinSelect('joints', 'Frame Joints', DOOR_JOINS, 'mortise-tenon'),
    { key: 'species', label: 'Timber Species', options: woodSpeciesOptions.map(({ value, label }) => ({ value, label })), default: 'pine' },
  ];
  readonly defaults = {
    stileWidth: 95, topRailWidth: 95, lockRailWidth: 195, lockRailHeight: 1000, friezeRailWidth: 95,
    bottomRailWidth: 195, muntinWidth: 95, panelThickness: 12, grooveDepth: 12, panelClearance: 2,
    /** 0 = through tenons (the full stile width). */
    tenonLength: 0,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const model = this.model(inputs, selects);
    return { templateId: this.id, inputs, selects, defaults: { ...this.defaults, ...pickAdvanced(this.inputs, inputs) }, cutList: cutListFromModel(model) };
  }

  model(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const m = this.buildModel(inputs, selects);
    return { ...m, annotations: panelDoorAnnotations(m) };
  }

  private buildModel(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
    const v = resolveInputs(this.inputs, inputs);
    const { H, W, D } = v;
    const {
      stileWidth: sw, topRailWidth: tw, lockRailWidth: lw, lockRailHeight: lh, friezeRailWidth: fw,
      bottomRailWidth: bw, muntinWidth: mw, panelThickness: pt, grooveDepth: gd, panelClearance: pc,
    } = { ...this.defaults, ...v };
    // older saved projects carried the panel count as a number input
    const legacy = String(inputs?.panelCount ?? '');
    const layout: PanelLayout = (PANEL_LAYOUTS as readonly string[]).includes(selects?.panels) ? (selects.panels as PanelLayout)
      : (PANEL_LAYOUTS as readonly string[]).includes(legacy) ? (legacy as PanelLayout) : '4';
    const join = pickJoin(selects?.joints, DOOR_JOINS, 'mortise-tenon');
    const mt = join === 'mortise-tenon';
    const species = woodSpeciesOptions.some((s) => s.value === selects?.species) ? selects.species : 'pine';
    const split = layout === '4' || layout === '6';
    const tl = v.tenonLength > 0 ? v.tenonLength : sw;
    const through = tl >= sw;

    // ── Checks ─────────────────────────────────────────────────────────────
    if (mt && v.tenonLength > sw) throw new InputError('tenonLength', `Tenon length (${v.tenonLength} mm) can't be longer than the stile width (${sw} mm)`);
    if (pt > D - 12) throw new InputError('panelThickness', `Panels (${pt} mm) must be at least 12 mm thinner than the ${D} mm door`);
    if (pc > gd - 4) throw new InputError('panelClearance', `Panel clearance (${pc} mm) must leave at least 4 mm of panel in the ${gd} mm groove`);
    const minMember = Math.min(sw, tw, bw, ...(layout !== '1' ? [lw] : []), ...(layout === '6' ? [fw] : []), ...(split ? [mw] : []));
    if (gd > minMember / 3) throw new InputError('grooveDepth', `Grooves (${gd} mm) are too deep for ${minMember} mm frame members (at most a third of the width)`);
    const openW = W - 2 * sw - (split ? mw : 0);
    if (openW < (split ? 200 : 120)) throw new InputError('stileWidth', `Stiles${split ? ' and muntin' : ''} leave less than ${split ? '100 mm per panel' : '120 mm of panel'} in a ${W} mm door`);

    // ── Rails, bottom to top ───────────────────────────────────────────────
    type Rail = { id: string; spec: string; name: string; y: number; width: number; explode: Vec3 };
    const E = Math.max(W, H) * 0.25;
    const rails: Rail[] = [{ id: 'door-rail-bottom', spec: 'door-rail-bottom', name: 'Bottom rail', y: 0, width: bw, explode: [0, -E * 0.3, 0] }];
    if (layout !== '1') {
      const y = Math.round(lh - lw / 2);
      const above = H - tw - (y + lw);
      const needAbove = layout === '6' ? 2 * 150 + fw : 150;
      if (y - bw < 150 || above < needAbove) {
        throw new InputError('lockRailHeight', `Lock rail at ${lh} mm leaves too little panel ${y - bw < 150 ? 'below' : 'above'} it (allow ${Math.ceil(bw + 150 + lw / 2)} to ${Math.floor(H - tw - needAbove - lw / 2)} mm)`);
      }
      rails.push({ id: 'door-rail-lock', spec: 'door-rail-lock', name: 'Lock rail', y, width: lw, explode: [0, 0, 0] });
      if (layout === '6') {
        // short top panels, about 30% of the space above the lock rail
        const top = Math.round((above - fw) * 0.3);
        rails.push({ id: 'door-rail-frieze', spec: 'door-rail-frieze', name: 'Frieze rail', y: H - tw - top - fw, width: fw, explode: [0, E * 0.15, 0] });
      }
    } else if (H - tw - bw < 300) {
      throw new InputError('H', `Top and bottom rails leave less than 300 mm of panel in a ${H} mm door`);
    }
    rails.push({ id: 'door-rail-top', spec: 'door-rail-top', name: 'Top rail', y: H - tw, width: tw, explode: [0, E * 0.3, 0] });

    // openings between consecutive rails, bottom row first
    const rowNames = rails.length === 2 ? [''] : rails.length === 3 ? ['bottom', 'top'] : ['bottom', 'middle', 'top'];
    const rows = rails.slice(0, -1).map((r, i) => ({ y0: r.y + r.width, y1: rails[i + 1].y, below: r, above: rails[i + 1], name: rowNames[i] }));
    const cols: [number, number][] = split ? [[sw, W / 2 - mw / 2], [W / 2 + mw / 2, W - sw]] : [[sw, W - sw]];

    const parts: PartInstance[] = [];
    const timber = { category: 'solid' as const, material: species };
    const byId = (id: string) => parts.find((p) => p.id === id)!;
    const railLen = W - 2 * sw;

    // ── Stiles ─────────────────────────────────────────────────────────────
    const stile = { ...timber, partSpecId: 'door-stile', specName: 'Stiles', size: { length: H, width: sw, thickness: D }, group: 'frame', notes: through && mt ? 'Full height, through-mortised for the rails' : 'Full height' };
    parts.push(placePart({ ...stile, features: [], id: 'door-stile-l', name: 'Hanging stile (left)', explode: [-E * 0.6, 0, 0] }, [0, 0, 0], 'YXZ'));
    parts.push(placePart({ ...stile, features: [], id: 'door-stile-r', name: 'Closing stile (right)', explode: [E * 0.6, 0, 0] }, [W - sw, 0, 0], 'YXZ'));
    const stileIds = ['door-stile-l', 'door-stile-r'];

    for (const r of rails) {
      parts.push(placePart({
        ...timber, id: r.id, partSpecId: r.spec, name: r.name, size: { length: railLen, width: r.width, thickness: D }, features: [],
        group: 'frame', explode: r.explode, notes: mt ? `Tenoned ${through ? 'through' : 'into'} the stiles` : `${join === 'dowel' ? 'Dowelled' : 'Screwed'} between the stiles`,
      }, [sw, r.y, 0], 'XYZ'));
    }

    // ── Muntins ────────────────────────────────────────────────────────────
    const muntinIds: string[] = [];
    if (split) {
      rows.forEach((row, i) => {
        const id = `door-muntin-${i + 1}`;
        muntinIds.push(id);
        parts.push(placePart({
          ...timber, id, partSpecId: id, name: `Muntin (${row.name} row)`, specName: `Muntin, ${row.name} row`,
          size: { length: row.y1 - row.y0, width: mw, thickness: D }, features: [], group: 'frame', explode: [0, 0, -E * 0.25],
          notes: mt ? 'Stub tenoned into the rails' : 'Dowelled to the rails',
        }, [W / 2 - mw / 2, row.y0, 0], 'YXZ'));
      });
    }

    // ── Panels ─────────────────────────────────────────────────────────────
    const zc = D / 2;
    const into = gd - pc; // how far each panel edge goes into its groove
    const panelIds: string[] = [];
    const grooveJ: Joint[] = [];
    const grooved = new Set<string>();
    // groove the whole edge of `member` that faces `outward` (world direction)
    const groove = (memberId: string, outward: Vec3) => {
      const key = `${memberId}:${outward.join(',')}`;
      if (grooved.has(key)) return;
      grooved.add(key);
      const m = byId(memberId);
      const b = worldBox(m);
      const c: Vec3 = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, zc];
      const axis = outward[0] !== 0 ? 0 : 1;
      c[axis] = outward[axis] > 0 ? b.max[axis] : b.min[axis];
      m.features.push(featureAt(m, 'groove', c, outward, { length: m.size.length, width: pt, depth: gd }, 'Panel groove'));
    };
    rows.forEach((row, ri) => {
      cols.forEach(([x0, x1], ci) => {
        const id = `door-panel-${ri + 1}-${ci + 1}`;
        panelIds.push(id);
        const where = [row.name, split ? (ci === 0 ? 'left' : 'right') : ''].filter(Boolean).join(' ');
        parts.push(placePart({
          ...timber, id, partSpecId: `door-panel-${ri + 1}`, specName: `Panels${row.name ? `, ${row.name} row` : ''}`,
          name: `Panel${where ? ` (${where})` : ''}`,
          size: { length: row.y1 - row.y0 + 2 * into, width: x1 - x0 + 2 * into, thickness: pt }, features: [], group: 'panels',
          explode: [(split ? (ci === 0 ? -1 : 1) : 0) * E * 0.1, 0, -E * 0.7], notes: 'Raised and fielded, grain vertical; not glued',
        }, [x0 - into, row.y0 - into, zc - pt / 2], 'YXZ'));
        const left = ci === 0 ? 'door-stile-l' : muntinIds[ri];
        const right = ci === cols.length - 1 ? 'door-stile-r' : muntinIds[ri];
        const sides: [string, Vec3][] = [[left, [1, 0, 0]], [right, [-1, 0, 0]], [row.below.id, [0, 1, 0]], [row.above.id, [0, -1, 0]]];
        for (const [member, outward] of sides) {
          groove(member, outward);
          grooveJ.push({ id: `j-${id}-${member}`, type: 'groove', parts: [id, member], dims: { width: pt, depth: gd, clearance: pc } });
        }
      });
    });

    // ── Frame joints ───────────────────────────────────────────────────────
    const tt = Math.round(D / 3);
    const tenonFor = (width: number) => Math.round(Math.min(width * 0.75, width - 2 * gd));
    const cornerJ: Joint[] = [];
    const cornerFix: string[] = [];
    for (const r of rails) {
      for (const side of ['l', 'r'] as const) {
        const { joint, fixings } = joinCorner(join, { id: `j-${r.id}-${side}`, rail: byId(r.id), post: byId(`door-stile-${side}`), end: side === 'l' ? 'left' : 'right', hidden: 1 },
          { length: tl, width: tenonFor(r.width), thickness: tt, note: through ? 'Through mortise, wedged' : undefined });
        cornerJ.push(joint);
        parts.push(...fixings);
        cornerFix.push(...fixings.map((f) => f.id));
      }
    }
    // muntins: stub tenons, or dowels for the butt-joint methods (a screw would not reach through a wide rail)
    const muntinJoin: JoinMethod = mt ? 'mortise-tenon' : 'dowel';
    const muntinJ: Joint[] = [];
    const muntinFix: string[] = [];
    rows.forEach((row, i) => {
      if (!split) return;
      for (const [end, rail] of [['left', row.below], ['right', row.above]] as const) {
        const stub = Math.min(40, Math.floor(rail.width / 2));
        const { joint, fixings } = joinCorner(muntinJoin, { id: `j-${muntinIds[i]}-${end === 'left' ? 'bot' : 'top'}`, rail: byId(muntinIds[i]), post: byId(rail.id), end, hidden: 1 },
          { length: stub, width: tenonFor(mw), thickness: tt });
        muntinJ.push(joint);
        parts.push(...fixings);
        muntinFix.push(...fixings.map((f) => f.id));
      }
    });
    const joints: Joint[] = [...cornerJ, ...muntinJ, ...grooveJ];

    // ── Build steps ────────────────────────────────────────────────────────
    const words = joinWording(join, { tenonLength: tl, T: D, postDepth: sw, railWidth: tw });
    const fg = frameJoinGuide(join, { T: D, postDepth: sw, railWidth: tw, tenonLength: tl, tenonThickness: tt, frame: 'door', through: mt && through });
    const firstRow = rows[0];
    const railList = rails.map((r) => `${r.name.toLowerCase()} ${r.width} mm`).join(', ');
    const steps: Omit<BuildStep, 'n'>[] = [
      {
        title: 'Mark out the stiles', adds: stileIds, joints: [],
        dimensions: [{ from: [0, 0, 0], to: [0, H, 0], label: `${H} door height` }],
        tools: ['Tape measure', 'Square', 'Marking gauge'],
        tip: `Clamp the stiles together and square the rail positions across both, so the joints line up.${mt && through ? ' Mark the mortises on both edges: through mortises are chopped from each side to meet in the middle.' : ''}`,
        camera: 'front',
        guide: guide(
          'The two stiles run the full height and every rail joins into them, so marking both together is what makes the door come out square and the rails line up.',
          {
            markingOut: [
              `Plane the stiles straight and square to ${sw} × ${D} mm and cut them to ${H} mm${mt ? ', or leave them about 25 mm long at each end as horns so the ends do not split while you chop the mortises' : ''}.`,
              'Pick the face side and face edge of each stile and mark them. The face edges go towards the inside of the door.',
              'Clamp the two stiles together, face edges up and ends level.',
              `Measure every rail position from the bottom end and square it across both stiles at once: rails are ${railList} wide.`,
              'Write the name of each rail across its position so nothing gets swapped later.',
            ],
            how: ['Unclamp, and carry the lines round onto the face and back of each stile with a square.'],
            checks: ['Lay the stiles side by side again: every line should meet its partner exactly.'],
            safety: [SAFETY.heavy],
            mistakes: [
              'Measuring each stile separately with a tape: small errors add up and the rails end up out of line. Mark both at once.',
              'Marking a pair of left stiles. Lay them out as they sit in the door, face sides up, before you mark.',
            ],
          },
        ),
      },
      {
        title: mt ? 'Cut the rails, muntins and joints' : words.cutTitle, adds: [...rails.map((r) => r.id), ...muntinIds], joints: [],
        dimensions: [{ from: [sw, 0, 0], to: [W - sw, 0, 0], label: `${railLen} rail shoulders${words.shoulderNote}` }],
        tools: mt ? ['Mortise chisel', 'Tenon saw', 'Mortise gauge', 'Router'] : words.cutTools,
        tip: mt
          ? `Tenons are ${tt} mm thick, lined up with the panel grooves, and ${through ? 'run right through the stiles to be wedged' : `${tl} mm long`}.${split ? ' Muntins get short stub tenons into the rails.' : ''}`
          : `${words.cutTip}${split ? ' Muntins are dowelled to the rails.' : ''}`,
        camera: 'front',
        guide: guide(
          'These joints hold the door together for decades. A door is heavy and gets slammed, so the joints need to be tight.',
          {
            markingOut: [
              `Cut the rails to ${railLen} mm between the shoulders${mt ? ` plus the tenon at each end (${through ? `the full ${sw} mm stile width, plus a little to trim` : `${tl} mm`})` : ''}.`,
              ...(split ? [`Cut each muntin to the gap between its rails plus ${mt ? 'a short stub tenon at each end' : 'nothing extra (it is dowelled)'}.`] : []),
            ],
            how: mt ? [`Keep the tenons ${tt} mm thick and in the middle of the thickness, so they line up with the ${pt} mm panel grooves cut next.`] : [],
          },
          fg.cut,
        ),
      },
      {
        title: 'Plough the panel grooves', adds: [], joints: [],
        dimensions: [],
        tools: ['Plough plane or router table', `${pt} mm groove cutter`],
        tip: `Groove every inside edge ${pt} mm wide and ${gd} mm deep, centred on the thickness so it lines up with the ${mt ? 'tenons' : 'joints'}.`,
        camera: 'detail', focus: [sw, firstRow.y0 + (firstRow.y1 - firstRow.y0) / 2, zc],
        guide: guide(
          'The panels sit loose in these grooves. Solid wood swells and shrinks across its width with the seasons, so a glued panel would split; a floating panel just moves in its groove.',
          {
            markingOut: [
              'Mark every edge that faces a panel with a pencil squiggle: the inside edges of the stiles, both edges of middle rails and muntins, and one edge of the top and bottom rails.',
              `Set a marking gauge from the face side to show the groove: ${pt} mm wide, centred in the ${D} mm thickness.`,
            ],
            how: [
              `Set the plough plane or router fence so the cutter sits on your gauge lines, and the depth stop to ${gd} mm.`,
              'Always run the fence against the face side, so every groove is the same distance from the face.',
              'Take several light passes rather than one deep one.',
              ...(mt ? ['On the stiles, the groove runs into the mortises: that is fine, as the tenon fills it.'] : ['On the stiles, stop the groove short of the ends, or fill the exposed end with a small glued plug after assembly.']),
            ],
            checks: ['Try an offcut of panel thickness in each groove: it should slide along without forcing.'],
            safety: [SAFETY.router],
            mistakes: [
              'Running the fence against the back on some pieces: the grooves will not line up at the corners.',
              'Grooving an outside edge by mistake. Check for your pencil squiggle every time.',
            ],
          },
        ),
      },
    ];
    if (split) {
      steps.push({
        title: 'Fit the muntins to the rails', adds: muntinFix, joints: muntinJ.map((j) => j.id),
        dimensions: rows.map((r) => ({ from: [W / 2, r.y0, 0] as Vec3, to: [W / 2, r.y1, 0] as Vec3, label: `${r.y1 - r.y0} muntin shoulders` })),
        tools: mt ? ['Mortise chisel', 'Mallet'] : ['Dowel jig', 'Drill'],
        tip: 'Dry fit each muntin between its rails and check it sits square and in the middle of the door.',
        camera: 'front',
        guide: guide(
          'The muntins split each row into a left and right panel. They must sit exactly in the middle, or the panels will be different widths and it will show.',
          {
            markingOut: [
              `Find the centre of each rail (half the rail length from either shoulder) and mark the muntin, ${mw} mm wide, either side of it.`,
              mt ? 'Mark a short stub mortise in the rail edge between those lines, in line with the groove.' : 'Mark two dowel positions across the muntin end and the rail edge together.',
            ],
            how: mt
              ? ['Chop each stub mortise in the rail edge (the groove gives you a start), and cut the stub tenons on the muntin ends to fit.']
              : ['Drill matching dowel holes in the muntin ends and the rail edges with the jig against the face side.'],
            checks: [
              'Dry fit each muntin between its rails: it should be square to them and the same distance from both stiles.',
              'Its grooves should line up with the grooves in the rails.',
            ],
            safety: [mt ? SAFETY.chisel : SAFETY.drill],
            mistakes: ['Measuring the centre from the outside of the stile instead of the shoulder line.'],
          },
        ),
      });
    }
    const panel1 = byId(panelIds[0]);
    steps.push(
      {
        title: 'Raise and field the panels', adds: panelIds, joints: [],
        dimensions: [{ from: [cols[0][0] - into, firstRow.y0 - into, 0], to: [cols[0][1] + into, firstRow.y0 - into, 0], label: `${panel1.size.width} panel width` }],
        tools: ['Panel-raising cutter or plane', 'Table saw'],
        tip: `Cut each panel ${pc} mm short of the groove bottom on every edge so it can move. Fit the panel edges to slide into the ${pt} mm grooves without forcing.`,
        camera: 'iso',
        guide: guide(
          'Raising means bevelling the edges of a thick panel down so they fit the groove. The flat raised middle is the field, and it gives the door its traditional look.',
          {
            markingOut: [
              `Measure each opening between the bottoms of the grooves, then take off ${pc} mm on each edge. For the first panel that gives ${panel1.size.width} × ${panel1.size.length} mm.`,
              'Run the grain up and down the door on every panel.',
              `Mark the edge thickness (${pt} mm) round the edges of each panel with a gauge, and pencil the edge of the field on the face about 40 mm in.`,
            ],
            how: [
              'Cut the panels to size, square.',
              'Raise the edges with a panel-raising cutter in a router table, taking light passes, or with a plane working down to your lines. Do the end grain edges first so any break-out is cleaned off by the long edges.',
              'Sand or finish the panels now (including the edges that go in the grooves), so bare wood does not show if they shrink later.',
            ],
            checks: [
              'Each panel edge should slide into a groove offcut without forcing.',
              `With the panel in the dry-fitted frame there should be about ${pc} mm of space at each edge.`,
            ],
            safety: [SAFETY.router, SAFETY.tableSaw, SAFETY.dust],
            mistakes: [
              'Cutting panels to fill the grooves completely: in a damp winter they swell and push the joints apart.',
              'Leaving the panel edges unfinished: a pale stripe appears when the panel shrinks in summer.',
            ],
          },
        ),
      },
      {
        title: 'Glue up the door', adds: cornerFix, joints: [...cornerJ.map((j) => j.id), ...grooveJ.map((j) => j.id)],
        dimensions: [{ from: [0, 0, 0], to: [W, 0, 0], label: `${W} door width` }],
        tools: mt ? ['Sash cramps', 'Glue', 'Hardwood wedges', 'Square'] : [...words.assembleTools, 'Square'],
        tip: `Glue the frame joints only: the panels float in their grooves. ${mt && through ? 'Drive glued wedges into each through tenon, then check the diagonals.' : words.assembleTip}`,
        camera: 'front',
        guide: guide(
          'This brings everything together. Glue only the frame joints: the panels must stay free to move.',
          {
            how: [
              `Lay one stile on the bench and stand the rails in it${split ? ', with the muntins between them' : ''}, then slide the panels into their grooves before the second stile goes on.`,
              'Do this whole sequence once without glue so you know the order.',
              'Keep glue out of the grooves. Put a dab of silicone or a small rubber spacer in the middle of each panel edge if you want to stop rattles.',
            ],
          },
          fg.assemble,
        ),
      },
      {
        title: 'Clean up and fit', adds: [], joints: [],
        dimensions: [],
        tools: ['Flush-cut saw', 'Smoothing plane', 'Sander'],
        tip: `${mt && through ? 'Saw the wedges and tenon ends flush with the stile edges, then plane' : 'Plane'} the door to its opening with about 2 to 3 mm gaps all round.`,
        camera: 'iso',
        guide: guide(
          'Doorways are rarely square. Fitting the door to its own opening is what makes it close nicely with even gaps.',
          {
            how: [
              ...(mt && through ? ['Saw the wedges and the ends of the tenons off flush with the stile edges with a flush-cut saw.'] : []),
              ...(mt ? ['Saw off the horns at the top and bottom of the stiles, flush with the rails.'] : []),
              'Plane the faces flush across the joints, working from the stiles onto the rails.',
              'Offer the door into the opening on packers and mark where it needs trimming: about 2 to 3 mm gap at the sides and top, and enough at the bottom to clear the floor covering.',
              'Plane the edges to your lines, putting a slight back bevel (lower at the back) on the lock edge so it closes without catching.',
              'Plane towards the middle on the top and bottom edges so you do not split the corners of the stiles.',
            ],
            checks: ['Hold the door in the opening on packers: gaps should be even down both sides and across the top.'],
            safety: [SAFETY.saw, SAFETY.dust, SAFETY.heavy],
            mistakes: [
              'Planing right off the end of a stile, which splits out the corner. Plane in from each end, or clamp a scrap block on.',
              'Taking all the trimming off one edge, so the stiles end up different widths. Share it between both edges.',
            ],
          },
        ),
      },
    );

    return {
      templateId: this.id,
      overall: { width: W, height: H, depth: D },
      parts,
      joints,
      steps: finishSteps(this.id, steps),
      beforeYouStart: beforeYouStart([
        'Buy timber that is straight and dry (kiln dried, 10 to 12% moisture). A door made from bent or wet timber will twist after it is hung.',
        'Measure the doorway at the top, middle and bottom, and use the smallest of each. Plan to plane the door to fit at the end.',
      ]),
    };
  }
}
