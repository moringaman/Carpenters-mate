import { Template } from '../Template';
import { cabinetAnnotations } from '../modelAnnotations';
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
import type { JoinMethod } from '@carpenters-mate/shared-types';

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
    const m = this.buildModel(inputs, selects);
    return { ...m, annotations: cabinetAnnotations(m) };
  }

  private buildModel(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel {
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
        const tenon = { length: tl, width: Math.round(width * 0.75), thickness: Math.round(t / 3) };
        const { joint, fixings } = joinCorner(frameJoin, { id, rail: part(rail), post: part(`cab-stile-${side}`), end: side === 'l' ? 'left' : 'right', hidden: 1 }, tenon);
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
    const cg = carcassJoinGuide(carcassJoin, tb, t);
    const fg = frameJoinGuide(frameJoin, { T: t, postDepth: sw, railWidth: rw, tenonLength: tl, frame: 'face frame' });
    const doorW = doorIds.length ? part(doorIds[0]).size.width : 0;
    const hingeCount = doorH > 900 ? 3 : 2;
    const steps: Omit<BuildStep, 'n'>[] = [
      {
        title: 'Prepare the sides', adds: ['cab-side-l', 'cab-side-r'], joints: [],
        dimensions: [
          { from: [0, k, z0], to: [0, H, z0], label: `${carcassH} side height` },
          { from: [0, k, z0], to: [0, k, back], label: `${D} side depth` },
        ],
        tools: ['Tape measure', 'Square', 'Shelf-pin jig', '5mm drill bit'],
        tip: 'Drill the shelf-pin holes now while the sides are flat on the bench. Mark them as a mirrored pair.',
        camera: 'iso',
        guide: guide(
          'The sides set the height and depth of the whole cabinet. The shelf-pin holes are much easier to drill now, while the sides lie flat, than once the box is built.',
          {
            markingOut: [
              `Cut both sides to ${carcassH} × ${D} mm. The sides stop ${k} mm short of the floor: the face frame covers that gap (the kick).`,
              'Lay the two sides next to each other, inside faces up and front edges together, so they mirror each other. Write L, R and FRONT on each in pencil.',
              `Mark two rows of shelf-pin holes on each side, about 37 mm in from the front edge and the same from the back edge (which is ${bk} mm in front of the back of the side, where the back panel goes).`,
            ],
            how: [
              'Clamp the shelf-pin jig to the side with its fence on the front edge and its end against the bottom of the side.',
              `Drill 5 mm holes about 10 mm deep, starting about 100 mm above the bottom panel and stopping about 100 mm below the top. Use a depth stop: the side is only ${t} mm thick.`,
              'Move the jig to the back row and drill it the same way, then repeat on the other side, always measuring from the bottom end and front edge.',
            ],
            checks: [
              'Each side should measure the same along both edges, and its diagonals should match.',
              'Hold the two sides together, inside faces touching: the rows of holes should line up exactly.',
            ],
            safety: [SAFETY.drill],
            mistakes: [
              'Drilling both sides the same way round, so on one of them the holes end up on the outside. Lay them out as a mirrored pair first.',
              'Drilling right through the side. Set the depth stop and test it on an offcut.',
              'Starting the jig from the top on one side and the bottom on the other: the shelves will not sit level.',
            ],
          },
        ),
      },
      {
        title: 'Fix the bottom', adds: ['cab-bottom', ...carcassFix.bottom], joints: ['j-bottom-l', 'j-bottom-r'],
        dimensions: [{ from: [t, k, z0], to: [W - t, k, z0], label: `${innerW} inside width` }],
        tools: carcassTools[carcassJoin],
        tip: `Keep the bottom flush with the front edges of the sides; it stops ${bk}mm short at the back for the back panel. ${carcassHow[carcassJoin]}`,
        camera: 'iso',
        guide: guide(
          'The bottom joins the two sides and sets the inside width. Everything else is measured from it, so take care to get it square.',
          { markingOut: [`Cut the bottom to ${innerW} × ${tbDepth} mm. The inside width is the overall width less both sides: ${W} − 2 × ${t} = ${innerW} mm.`] },
          cg,
          {
            how: [`Set the bottom level with the bottom ends of the sides and flush with their front edges. It is ${bk} mm shorter than the sides at the back, which leaves a space for the back panel.`],
            checks: [CHECK.squareCorner, 'Run a finger along the front: the bottom should be flush with both sides.'],
            safety: [SAFETY.drill, SAFETY.glue],
            mistakes: ['Pushing the bottom to the back. The gap belongs at the back; the front edges must be flush.'],
          },
        ),
      },
      {
        title: 'Fix the top', adds: ['cab-top', ...carcassFix.top], joints: ['j-top-l', 'j-top-r'],
        dimensions: [{ from: [0, H, z0], to: [W, H, z0], label: `${W} overall width` }],
        tools: carcassTools[carcassJoin],
        tip: 'Measure both diagonals before the glue grabs; they should match to within 1mm.',
        camera: 'iso',
        guide: guide(
          'With the top on, the four panels become a rigid box. This is the moment to get it square, because once the glue sets it stays whatever shape it is in.',
          { markingOut: [`Cut the top to the same size as the bottom: ${innerW} × ${tbDepth} mm.`] },
          cg,
          {
            how: [
              'Fit the top flush with the top ends and front edges of the sides, the same way as the bottom.',
              'Stand the box on its front edges on a flat floor while you check it and while the glue sets.',
            ],
            checks: [
              CHECK.diagonals('the front of the box'),
              `Measure the inside width at the top, middle and bottom. All three should be ${innerW} mm; if the middle is less, the cramps are too tight and are bowing the sides.`,
            ],
            safety: [SAFETY.glue],
            mistakes: ['Leaving the diagonal check until the glue has set. Check straight away while you can still push the box square.'],
          },
        ),
      },
      {
        title: 'Fit the back panel', adds: ['cab-back'], joints: ['j-back-top', 'j-back-bottom'],
        dimensions: [{ from: [t, k, back], to: [t, H, back], label: `${carcassH} back height` }],
        tools: ['Drill/driver', '4×16mm screws'],
        tip: 'The back squares the carcass. Fix one corner, check the diagonals, then screw the rest.',
        camera: 'back',
        guide: guide(
          'Without a back, a box can lean sideways like a parallelogram (racking). A back fixed while the box is square locks it square for good.',
          {
            markingOut: [
              `Cut the back to ${carcassH} × ${innerW} mm. Use a factory corner of the sheet for one corner: it is usually truly square.`,
              'On the outside of the back, pencil a line over the middle of the top and bottom edges so your screws hit them.',
            ],
            how: [
              'Lay the cabinet on its front. Drop the back in between the sides, resting on the back edges of the top and bottom.',
              'Drill a 2.5 mm pilot hole and drive one 4 × 16 mm screw at one corner.',
              'Check the diagonals. Push the box until they match, then screw the opposite corner.',
              'Fix the rest of the screws about 150 mm apart along the top and bottom.',
            ],
            checks: [CHECK.diagonals('the back')],
            safety: [SAFETY.drill],
            mistakes: [
              'Screwing all the way round before checking square, which locks the box out of square.',
              'Screws that miss the edge of the top or bottom and burst out inside. Follow your pencil lines.',
            ],
          },
        ),
      },
      {
        title: 'Build the face frame', adds: ['cab-stile-l', 'cab-stile-r', 'cab-rail-top', 'cab-rail-bottom', ...frameFix],
        joints: ['j-ff-top-l', 'j-ff-top-r', 'j-ff-bot-l', 'j-ff-bot-r'],
        dimensions: [
          { from: [sw, openingBottom, 0], to: [W - sw, openingBottom, 0], label: `${railLen} opening width${frameMT ? ` (rails ${railLen + 2 * tl} with tenons)` : ''}` },
          { from: [sw, openingBottom, 0], to: [sw, H - rw, 0], label: `${H - rw - openingBottom} opening height` },
        ],
        tools: [...new Set([...fw.cutTools, ...fw.assembleTools])],
        tip: frameJoin === 'pocket-screw' ? 'Drill the pocket holes on the back face of the rails so they are hidden.' : `${fw.cutTip} ${fw.assembleTip}`,
        camera: 'front',
        guide: guide(
          'The face frame covers the raw plywood edges, stiffens the front and gives the doors a frame to sit in. It is built flat on the bench as a separate frame.',
          {
            markingOut: [
              `Cut the two stiles to the full height, ${H} mm, and ${sw} mm wide.`,
              `Cut the rails to ${railLen} mm${frameMT ? ` between the shoulders, plus a ${tl} mm tenon on each end (${railLen + 2 * tl} mm overall)` : ''}. The top rail is ${rw} mm wide; the bottom rail is ${rw + k} mm wide because it also covers the kick.`,
            ],
          },
          fg.cut,
          fg.assemble,
          { checks: [`The opening should measure ${railLen} × ${H - rw - openingBottom} mm.`] },
        ),
      },
      {
        title: 'Attach the face frame', adds: [], joints: ['j-ff-side-l', 'j-ff-side-r'],
        dimensions: [{ from: [0, 0, 0], to: [0, 0, back], label: `${D + t} overall depth` }],
        tools: ['Wood glue', 'Pin nailer', 'Clamps'],
        tip: 'Line the stiles up flush with the outside faces of the sides.',
        camera: 'iso',
        guide: guide(
          'Glued to the box, the frame and carcass act as one, so the front cannot bow or rack. The frame runs to the floor, which is why the sides stop short.',
          {
            how: [
              'Lay the cabinet on its back. Spread a thin line of glue along the front edges of both sides.',
              `Set the face frame on top with the outside edges of the stiles flush with the outside faces of the sides. The stiles are ${sw} mm wide, so they overhang the inside by ${sw - t} mm.`,
              'Clamp at the top and bottom, check both sides are still flush, then pin through the stiles into the side edges about every 200 mm.',
              'Leave the clamps on until the glue has set.',
            ],
            checks: [
              'Run your fingers down each outside corner: the frame and side should be flush. If the frame is a little proud, plane or sand it flush once the glue is dry.',
              'The bottom rail should sit flat on the floor with the sides clear of it.',
            ],
            safety: [SAFETY.nailer],
            mistakes: ['Lining the frame up flush on one side so it overhangs on the other. Centre it and check both sides before you pin.'],
          },
        ),
      },
    ];
    if (shelfIds.length) {
      steps.push({
        title: 'Fit the shelves', adds: shelfIds, joints: shelfIds.map((id) => `j-${id}`),
        dimensions: [{ from: [t, innerBottom, z0], to: [W - t, innerBottom, z0], label: `${shelfLen} shelf length` }],
        tools: ['Shelf pins'],
        tip: `Shelves are ${shelfClearance}mm shorter than the inside width so they drop in easily.`,
        camera: 'front',
        guide: guide(
          'Shelves resting on pins can be moved later to suit what you store.',
          {
            markingOut: [`Cut ${shelfIds.length === 1 ? 'the shelf' : `the ${shelfIds.length} shelves`} to ${shelfLen} × ${tbDepth} mm: ${shelfClearance} mm shorter than the inside width so ${shelfIds.length === 1 ? 'it lifts' : 'they lift'} in and out.`],
            how: [
              'Push four shelf pins into the same row of holes front and back, on both sides.',
              'Tilt the shelf in, level it and lower it onto the pins.',
            ],
            checks: [CHECK.level],
            mistakes: [
              'Cutting the shelves to the exact inside width: they jam. Keep the clearance.',
              'Using a different row of holes on one side. Count the holes from the bottom on both sides.',
            ],
          },
        ),
      });
    }
    if (doorIds.length) {
      steps.push({
        title: 'Hang the doors', adds: doorIds, joints: doorIds.map((id) => `j-${id}`),
        dimensions: [{ from: [sw + g, openingBottom + g, 0], to: [sw + g, openingBottom + g + doorH, 0], label: `${doorH} door height` }],
        tools: ['35mm Forstner bit', 'Hinge jig', 'Screwdriver'],
        tip: `Shim with ${g}mm spacers all round, then adjust the hinges for an even gap.`,
        camera: 'front',
        guide: guide(
          'The doors sit inside the frame opening with an even gap all round. Concealed hinges adjust in three directions, so you can fine-tune the gaps after hanging.',
          {
            markingOut: [
              `Cut ${doorIds.length > 1 ? 'each door' : 'the door'} to ${doorH} × ${Math.round(doorW)} mm. That leaves a ${g} mm gap all round${doorIds.length > 1 ? ' and between the pair' : ''}.`,
              `Mark which edge of each door is the hinge edge. On the back of the door, mark ${hingeCount} hinge cup centres about 100 mm from the top and bottom${hingeCount > 2 ? ' and one in the middle' : ''}, and the distance in from the edge that your hinge instructions give (often 21.5 to 22.5 mm).`,
            ],
            how: [
              'Bore each 35 mm cup hole 13 mm deep with a Forstner bit in a hinge jig or drill stand.',
              'Press the hinges into the cups square to the edge and screw them in.',
              `Stand the door in the opening on ${g} mm spacers, open it, and mark and screw the mounting plates to the inside of the stile.`,
              'Clip the hinges onto the plates and adjust: the front screw moves the door sideways, the rear screw moves it in and out.',
            ],
            checks: [`The gap should be an even ${g} mm all round, and the door face flush with the frame.`, 'Open and close each door: nothing should rub.'],
            safety: [SAFETY.drill],
            mistakes: [
              'Boring the cup too deep and through the face of the door. Set the depth to 13 mm and test on an offcut.',
              'Boring the cups on the wrong edge. Mark the hinge edge before you drill.',
              'Using full-overlay hinges: inset doors need inset (or face-frame) hinges and plates.',
            ],
          },
        ),
      });
    }

    return {
      templateId: this.id,
      overall: { width: W, height: H, depth: D + t },
      parts,
      joints,
      steps: finishSteps(this.id, steps),
      beforeYouStart: beforeYouStart([
        'Sheet edges chip when sawn. Put masking tape over the cut line and score it with a knife first, and cut with the good face down on a circular saw.',
        'If you have no table saw or track saw, most timber merchants will cut sheets to size for you. Take the Cut list tab with you.',
      ]),
    };
  }
}
