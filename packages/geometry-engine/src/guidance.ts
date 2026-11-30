import type { BuildStep, GlossaryTerm, JoinMethod, StepGuide } from '@carpenters-mate/shared-types';
import { dowelSize, fixingCount, pocketScrewLength, throughScrewSize } from './joinery';
import type { ButtMethod } from './joinery';

/**
 * Beginner guidance shared by every design: the glossary, safety notes, and
 * the marking-out / cutting / gluing instructions for each join method. The
 * numbers come from the same helpers the 3D model uses (dowel sizes, screw
 * lengths, tenon sizes), so the words always match the model.
 */

// ── Glossary ────────────────────────────────────────────────────────────────

interface Entry extends GlossaryTerm {
  /** Matches the word in step text (whole words, any case). */
  match: RegExp;
  /** Designs the word belongs to; others never show it (e.g. "head" means a window head only on a window). */
  only?: string[];
}

const entry = (term: string, meaning: string, pattern?: string, only?: string[]): Entry => ({
  term,
  meaning,
  match: new RegExp(`\\b(${pattern ?? term.toLowerCase()})\\b`, 'i'),
  ...(only ? { only } : {}),
});
const SASH = ['box-sash'];
const SHUTTER = ['plantation-shutter'];

/** Trade words used in the build steps, in plain English. */
export const GLOSSARY: Entry[] = [
  // frame parts
  entry('Stile', 'An upright piece at the side of a frame, door or sash. Rails join into it.', 'stiles?'),
  entry('Rail', 'A cross piece of a frame, running between the stiles.', 'rails?'),
  entry('Muntin', 'A short upright in the middle of a door, running between two rails.', 'muntins?'),
  entry('Shoulder', 'Where the end of a rail meets the edge of the stile. The shoulder length is the rail length between its two shoulders.', 'shoulders?'),
  entry('Mortise', 'A rectangular hole cut into a piece of wood for a tenon to fit into.', 'mortises?|mortice[sd]?'),
  entry('Tenon', 'A tongue cut on the end of a rail. It slides into a mortise and is glued.', 'tenons?|tenoned'),
  entry('Through tenon', 'A tenon that goes all the way through the stile and shows on the outside edge, where it can be wedged.', 'through (tenons?|mortises?)'),
  entry('Stub tenon', 'A short tenon that goes only part way into the other piece.', 'stub[- ]tenon(s|ed)?'),
  entry('Cheek', 'The two wide, flat faces of a tenon.', 'cheeks?'),
  entry('Wedge', 'A thin tapered slip of hardwood driven into a saw cut in a through tenon, so the joint cannot pull out.', 'wedges?|wedged'),
  entry('Horn', 'A length of stile left on past the joint. It stops the end splitting while you chop the mortise; on a top sash it stays on as decoration.', 'horns?'),
  entry('Long-and-short shoulders', 'Shoulders cut to different lengths on the front and back of a rail, so the rail fills a rebate on one side and still meets the stile on the other.', 'long-and-short shoulders?'),
  // recesses
  entry('Rebate', 'An L-shaped step cut along the edge of a piece, for example to hold glass or a back panel.', 'rebates?|rebated'),
  entry('Groove', 'A slot cut along a piece with a wall on each side, for a panel or bead to sit in.', 'grooves?|grooved'),
  entry('Plough', 'To cut a groove along the grain, with a plough plane or a router.', 'plough(ed|ing)?'),
  entry('Housing', 'A slot cut across a piece for another piece to sit in.', 'housings?|housed'),
  // fixings
  entry('Dowel', 'A round wooden peg glued into matching holes in two pieces to join them and keep them lined up.', 'dowels?|dowelled|doweled'),
  entry('Pocket hole', 'A hole drilled at a shallow angle with a jig, so a screw can go out through the end of one piece into the next.', 'pocket[- ]holes?|pocket screws?'),
  entry('Pilot hole', 'A small hole drilled first so a screw goes in straight and does not split the wood.', 'pilot[- ]?(holes?|drill(ed)?)?'),
  entry('Counterbore', 'A wider, shallow hole drilled first so the screw head sits below the surface. A wooden plug is glued in on top to hide it.', 'counterbor(e|ed|es)'),
  entry('Countersink', 'A cone-shaped recess so a screw head sits flush with the surface.', 'countersinks?|countersunk'),
  entry('Plug', 'A short disc of wood cut with a plug cutter and glued into a counterbore to hide a screw.', 'plug cutter|plugged|a plug into|the plugs?'),
  entry('Clout nail', 'A short galvanised nail with a large flat head.', 'clout nails?'),
  // marking and checking
  entry('Face side and face edge', 'The two best, straight surfaces you pick on each piece and mark (a loop on the face, a V on the edge). Measure and gauge from these only, so everything lines up.', 'face (side|edge|mark)s?'),
  entry('Marking gauge', 'A fence on a stem with a pin or wheel. Slide it along an edge to scratch a line a set distance from that edge.', 'marking gauge'),
  entry('Mortise gauge', 'A marking gauge with two pins, so it marks both sides of a mortise or tenon in one pass.', 'mortise gauge'),
  entry('Storey rod', 'A straight strip of wood with every important position marked on it full size. Marking from one rod keeps matching parts identical.', 'storey rods?'),
  entry('Square', 'As a tool: an L-shaped rule for marking and checking 90°. As a check: a frame is square when every corner is 90°, which you test by measuring the diagonals.', 'square(d|ness)?|try square'),
  entry('Diagonals', 'Measure from one corner to the opposite corner, then across the other two. If the two measurements match, the frame is square.', 'diagonals?'),
  entry('Winding', 'A twist: the frame or board does not lie flat, so one corner lifts. Check by sighting across two straight sticks laid on it.', 'winding|in wind|twist(ed)?'),
  entry('Kerf', 'The width of the cut a saw blade makes.', 'kerf'),
  entry('Flush', 'Level with the surface next to it, with no step.', 'flush'),
  entry('Proud', 'Standing out above the surface next to it.', 'proud'),
  entry('Scribe', 'Mark a piece to the shape of an uneven wall or floor, then trim to the line so it fits tight.', 'scrib(e|ed|ing)'),
  entry('Dry fit', 'Putting the parts together without glue first, to check they fit and to rehearse the glue-up.', 'dry[- ](fit|run)s?'),
  entry('Squeeze-out', 'Glue pushed out of a joint as it closes. Wipe it with a damp cloth or let it go rubbery and pare it off.', 'squeeze[- ]out'),
  entry('Packers', 'Thin plastic or wooden shims slid behind or under a part to set its position or level it.', 'packers?|packed|packing'),
  entry('Plumb', 'Exactly upright, checked with a spirit level.', 'plumb'),
  entry('Spirit level', 'A straight bar with a bubble vial, for checking that something is exactly horizontal (level) or upright (plumb).', 'spirit level|levelled|levelling'),
  // tools
  entry('Sash cramp', 'A long bar clamp used to pull a frame together while the glue sets.', 'sash (cramps?|clamps?)'),
  entry('Brad-point bit', 'A wood drill bit with a sharp centre spike and spurs, so it starts exactly on the mark and cuts a clean hole.', 'brad[- ]point'),
  entry('Forstner bit', 'A flat-bottomed drill bit for wide, clean holes such as hinge cups.', 'forstner'),
  entry('Depth stop', 'A collar on a drill bit that stops the hole at a set depth.', 'depth stops?'),
  entry('Mitre', 'A joint where two pieces are cut at an angle (usually 45°) to meet at a corner.', 'mitres?|mitred'),
  // sheet work
  entry('Carcass', 'The main box of a cabinet or bookcase: sides, top, bottom and back.', 'carcass(es)?'),
  entry('Face frame', 'A solid-wood frame glued to the front of a carcass. It covers the sheet edges and stiffens the front.', 'face frames?'),
  entry('Inset', 'A door that sits inside the frame opening, flush with the front.', 'inset'),
  entry('Full overlay', 'A door or drawer front that covers the front edges of the carcass.', 'overlay'),
  entry('Kick', 'The recess at the bottom of a cabinet that leaves room for your toes.', 'kick'),
  entry('Plinth', 'The board that covers the space under a cabinet or bookcase, down to the floor.', 'plinths?'),
  entry('Lipping', 'A strip of solid wood glued to the edge of a board to stiffen it and hide the sheet edge.', 'lipping|lipped'),
  entry('Shelf pin', 'A small metal peg that pushes into a 5 mm hole to hold up an adjustable shelf.', 'shelf[- ]pins?'),
  entry('Hinge cup', 'The round part of a concealed hinge that sits in a 35 mm hole in the back of the door.', 'hinge cups?|cups'),
  entry('Mounting plate', 'The plate screwed inside the cabinet that a concealed hinge clips onto.', 'mounting plates?'),
  entry('Runner', 'A metal slide that a drawer runs on, one each side.', 'runners?'),
  // windows
  entry('Sash', 'An opening frame that holds the glass. A box sash window has a top (outer) sash and a bottom (inner) sash that slide up and down.', 'sash(es)?', SASH),
  entry('Meeting rail', 'The rail of each sash that meets the other sash in the middle of the window.', 'meeting rails?', SASH),
  entry('Cill', 'The bottom of a window frame. It slopes outwards so rain runs off.', 'cill', SASH),
  entry('Head', 'The top piece of a window frame.', 'head', SASH),
  entry('Weathering', 'The slope cut on the top of a cill so water runs away from the window.', 'weather(ing|ed)', SASH),
  entry('Pulley stile', 'The upright inside face of a box sash frame, that the sashes slide against. It holds the pulleys.', 'pulley stiles?', SASH),
  entry('Pocket piece', 'A removable section cut out of the pulley stile, so you can reach the weights inside the box.', 'pocket pieces?|pockets?', SASH),
  entry('Linings', 'The boards that form the box of a sash window: outer, inner and back linings.', 'linings?', SASH),
  entry('Parting bead', 'A thin strip in a groove in the pulley stile that keeps the two sashes apart.', 'parting beads?', SASH),
  entry('Parting slip', 'A thin strip hung inside the box that keeps the two weights apart so they do not knock together.', 'parting slips?', SASH),
  entry('Staff bead', 'The inside strip that holds the bottom sash in place. Screwed so it can come off.', 'staff beads?', SASH),
  entry('Sash weight', 'A cast iron or lead weight hung on a cord inside the box. It balances the sash so it stays where you leave it.', 'sash weights?|weights', SASH),
  entry('Sash cord', 'Waxed cotton cord that runs over the pulley from the sash to its weight.', 'sash cords?|cords?', SASH),
  entry('Mouse', 'A small weight on a string, dropped over a pulley to pull the cord through.', 'mouse', SASH),
  entry('Glazing bar', 'A thin moulded bar that divides the glass into smaller panes.', 'glazing bars?|bars', SASH),
  entry('Astragal bar', 'A glazing bar stuck to both faces of one big sealed unit, so it looks like separate panes.', 'astragal', SASH),
  entry('Putty', 'A soft paste used to bed glass in its rebate and seal it. It sets hard over a few weeks.', 'putty|front-putty', SASH),
  entry('Glazing sprig', 'A small flat pin pushed into the rebate to hold the glass while the putty sets.', 'sprigs?|sprig', SASH),
  entry('Glazing bead', 'A small timber strip pinned in the rebate to hold the glass in place.', 'glazing beads?', SASH),
  entry('Setting blocks', 'Small plastic blocks the glass sits on, so its edge does not touch the timber.', 'setting blocks?', SASH),
  entry('Back bedding', 'Glazing tape or sealant behind the glass, between it and the rebate.', 'back bedding|back putty', SASH),
  entry('Sealed unit', 'Double or triple glazing: panes held apart by a spacer bar and sealed round the edge.', 'sealed units?|units?', SASH),
  // shutters and doors
  entry('Louvre', 'One of the angled slats in a shutter.', 'louvres?', SHUTTER),
  entry('Louvre pin', 'A short pin in each end of a louvre that sits in a hole in the stile so the louvre can turn.', 'louvre pins?|pins?', SHUTTER),
  entry('Pitch', 'The distance from the centre of one louvre to the centre of the next.', 'pitch', SHUTTER),
  entry('Tilt rod', 'A rod that links all the louvres so they open and close together.', 'tilt (rods?|bars?)', SHUTTER),
  entry('Bi-fold', 'Two shutter panels hinged together so they fold back on each other.', 'bi-fold', SHUTTER),
  entry('Raised and fielded panel', 'A thick panel with its edges bevelled thinner so they fit the groove, leaving a raised flat area (the field) in the middle.', 'raised and fielded|field(ed)?'),
  entry('Floating panel', 'A panel left loose in its groove, not glued, so it can swell and shrink without splitting.', 'float(s|ing)?'),
];

/** The glossary entries a piece of text uses, in the order they first appear. */
export function termsIn(text: string, templateId?: string): GlossaryTerm[] {
  const found: { at: number; e: Entry }[] = [];
  for (const e of GLOSSARY) {
    if (e.only && (!templateId || !e.only.includes(templateId))) continue;
    const m = e.match.exec(text);
    if (m) found.push({ at: m.index, e });
  }
  return found.sort((a, b) => a.at - b.at).map(({ e }) => ({ term: e.term, meaning: e.meaning }));
}

/** All the words a step shows, for finding its glossary terms. */
function stepText(s: Omit<BuildStep, 'n'>): string {
  const g = s.guide;
  return [s.title, s.tip ?? '', ...s.tools, ...(g ? [g.why, ...g.how, ...(g.markingOut ?? []), ...(g.checks ?? []), ...(g.mistakes ?? [])] : [])].join(' \n ');
}

/** Number the steps and attach the trade words each one uses. */
export function finishSteps(templateId: string, steps: Omit<BuildStep, 'n'>[]): BuildStep[] {
  return steps.map((s, i) => {
    const terms = termsIn(stepText(s), templateId);
    return { n: i + 1, ...s, ...(terms.length ? { terms } : {}) };
  });
}

// ── Safety ──────────────────────────────────────────────────────────────────

export const SAFETY = {
  chisel: 'Keep both hands behind the cutting edge and clamp the work down rather than holding it. Chop over a bench leg so the blows go into something solid.',
  saw: 'Clamp the piece so it cannot move, and start the cut with gentle pull strokes. Keep your free hand well away from the line of the blade.',
  router: 'Wear eye and hearing protection and a dust mask. Clamp the work, keep both hands on the router, and feed against the rotation of the cutter (left to right when pushing away from you along an edge).',
  tableSaw: 'Use the riving knife and guard, and a push stick for anything narrower than a hand width. Never stand directly behind the blade, and never reach over it.',
  drill: 'Clamp small pieces; a catching bit can spin them out of your hand. Tie back long hair and loose sleeves.',
  dust: 'Wear a dust mask (FFP2 or better) when cutting or sanding MDF or hardwood, and vacuum rather than sweep.',
  glue: 'Wipe glue off your skin before it dries and keep it out of your eyes. Work somewhere ventilated if you use polyurethane glue.',
  glass: 'Wear cut-resistant gloves and safety glasses when handling glass. Carry it on edge, never flat, and have a second person for anything over about 1 m².',
  heavy: 'Get help lifting anything heavy, and lift with your legs, not your back.',
  weights: 'Sash weights are heavy and swing on their cords. Keep fingers clear of the pulleys and do not let a weight drop down the box.',
  ladder: 'Working at height: use a stable step ladder or platform and have someone foot it. Never lean out past the ladder sides.',
  nailer: 'Keep your free hand well away from the nose of a pin nailer and never point it at anyone. Disconnect it before clearing a jam.',
  electric: 'Check for hidden cables and pipes with a detector before drilling into walls.',
} as const;

// ── Before you start ────────────────────────────────────────────────────────

/** General advice before step 1, plus any for the particular design. */
export function beforeYouStart(extra: string[] = []): string[] {
  return [
    'Read every step once before you cut anything, so you know where each part is going.',
    'Bring the timber indoors for a few days before you start, so it settles to the room and does not move after it is cut.',
    'Pick the best face and best edge of each piece and mark them (a loop on the face, a V on the edge). Always measure, gauge and square from those two surfaces.',
    'Label every part in pencil with its name from the Parts tab as soon as you cut it. Matching pairs are easy to mix up.',
    'Measure twice, cut once. Mark with a sharp pencil or knife, and cut on the waste side of the line so the part keeps its full size.',
    'Do a dry fit (no glue) before every glue-up, and have your cramps, blocks and a damp cloth ready before you open the glue.',
    ...extra,
  ];
}

// ── Checks ──────────────────────────────────────────────────────────────────

export const CHECK = {
  diagonals: (what = 'the frame') => `Measure both diagonals of ${what}, corner to corner. They should match to within 1 mm. If one is longer, angle the cramps slightly along the long diagonal and tighten until they match.`,
  flat: (what = 'the frame') => `Check ${what} lies flat on the bench with no corner rocking (no winding). Cramps tightened too hard can bow it; ease them off if so.`,
  flushFaces: 'Run your fingertips across each joint: the faces should be flush, with no step you can feel.',
  shoulders: 'Look at the joint line on both faces: the shoulders should close tight with no gap of light showing.',
  squareCorner: 'Put a square in each inside corner. The blade should sit tight against both pieces with no gap.',
  level: 'Check level across and front to back with a spirit level, and pack under anything that is low.',
} as const;

// ── Frame joints (rails into stiles) ────────────────────────────────────────

export interface JoinGuideOpts {
  /** Thickness of the rails and stiles, mm. */
  T: number;
  /** How far a rail end goes into the stile (the stile width), mm. */
  postDepth: number;
  /** Width of the rails, mm. */
  railWidth: number;
  /** Mortise and tenon only. */
  tenonLength?: number;
  /** Mortise and tenon only; defaults to a third of `T`. */
  tenonThickness?: number;
  /** What the frame is called, e.g. "sash", "door", "face frame". */
  frame?: string;
  /** Mortise and tenon only: the tenons go right through the stile and are wedged. */
  through?: boolean;
}

/** Beginner guidance for cutting and for gluing up a frame corner made with `method`. */
export function frameJoinGuide(method: JoinMethod, o: JoinGuideOpts): { cut: Omit<StepGuide, 'why'>; assemble: Omit<StepGuide, 'why'> } {
  const frame = o.frame ?? 'frame';
  const dryFit = `Dry fit the whole ${frame} without glue first. If anything is tight, ease it now, not once the glue is on.`;
  const lay = 'Lay out the cramps, scrap blocks to protect the faces, a damp cloth, and a square and tape before you open the glue.';
  switch (method) {
    case 'mortise-tenon': {
      const tt = o.tenonThickness ?? Math.round(o.T / 3);
      const tl = o.tenonLength ?? 0;
      const through = !!o.through;
      return {
        cut: {
          markingOut: [
            'Mark the face side and face edge of every piece. Every gauge line is run from the face side.',
            `Lay the stiles side by side with their ends level and square the rail positions across all of them at once, so the joints line up.`,
            `Set the two pins of the mortise gauge to the width of your mortise chisel (about ${tt} mm, a third of the ${o.T} mm thickness), then set the fence so the pins sit in the middle of the thickness.`,
            through
              ? 'Without changing the gauge, mark the mortises on both the inside and outside edges of the stiles, and the tenons on the rail ends.'
              : 'Without changing the gauge, mark the mortises on the stile edges and the tenons on the rail ends and both edges.',
            through
              ? `Mark the shoulders on the rails with a knife and square, all round. The tenons run right through the ${o.postDepth} mm stile, so leave them a few millimetres long to trim off later.`
              : `Mark the shoulders on the rails with a knife and square, all round. The tenon is ${tl} mm long beyond the shoulder.`,
            'Cross-hatch the waste (the wood that will be cut away) in pencil so you never cut on the wrong side of a line.',
          ],
          how: [
            `Chop the mortises first: hold the chisel upright, start in the middle and work towards each end, levering the waste out. Stop 2 mm short of the end lines, then pare back to the lines at the end.`,
            through
              ? 'Chop from the inside edge a little over halfway, then turn the stile over and chop from the outside edge to meet it. Working from both sides stops the wood bursting out where the chisel comes through.'
              : `Go ${tl + 2} mm deep (2 mm more than the tenon) so the tenon never bottoms out before the shoulders close. Wrap tape round the chisel as a depth mark.`,
            ...(through ? ['On the outside edge only, widen each end of the mortise by about 2 mm, tapering to nothing halfway in. This flare is the room the wedges spread the tenon into.'] : []),
            'Saw the tenon cheeks on the waste side of the gauge lines, with the rail held upright in the vice, then saw the shoulders down to the cheeks along the knife line.',
            ...(through ? ['Saw two cuts down each tenon about 5 mm in from its edges, stopping 5 mm short of the shoulder. The wedges go in these.'] : []),
            'Try each tenon in its own mortise. If it is tight, pare the cheeks a little at a time with a sharp chisel. Number each pair so they go back together the same way.',
          ],
          checks: [
            'Each tenon should go in with firm hand pressure. If you need a hammer it is too tight; if it drops in or wobbles it is too loose.',
            CHECK.shoulders,
            CHECK.squareCorner,
          ],
          safety: [SAFETY.chisel, SAFETY.saw],
          mistakes: [
            'Gauging some pieces from the back instead of the face side: the joints come out stepped. Always run the gauge from the face side.',
            'Leaning the chisel while chopping, so the mortise runs off at an angle. Stand at the end of the stile and sight the chisel upright.',
            'Sawing on the line instead of beside it: the tenon ends up thin and loose. Leave the line on the tenon.',
            through
              ? 'Chopping right through from one side, which splits out the far edge. Chop from both edges.'
              : 'A mortise that is too shallow, so the shoulder will not close. Check the depth with a rule before you try the tenon.',
          ],
        },
        assemble: {
          how: [
            dryFit,
            lay,
            ...(through ? ['Cut two hardwood wedges for every tenon, as wide as the tenon is thick and tapering from about 5 mm to nothing.'] : []),
            'Brush glue thinly onto the mortise walls and the tenon cheeks (not the end of the tenon), then push each joint home.',
            'Put a sash cramp across each joint line, on scrap blocks, and tighten just until the shoulders close.',
            ...(through ? ['With the cramps on, dip the wedges in glue and tap them into the saw cuts in each tenon, outer wedges first, a little at a time on each so the tenon spreads evenly.'] : []),
            'Check the diagonals and that the frame is flat, then leave it in the cramps for at least an hour (overnight is better).',
          ],
          checks: [CHECK.diagonals(`the ${frame}`), CHECK.flat(`the ${frame}`), CHECK.shoulders],
          safety: [SAFETY.glue],
          mistakes: [
            'Too much glue: it is pushed out and stains the wood. A thin even coat is enough.',
            'Cramps placed off the joint line pull the frame out of square. Line each cramp up with the rail.',
            'Forgetting to check the diagonals until the glue has set. Check straight away while you can still adjust.',
            ...(through ? ['Driving one wedge all the way before the other: the tenon bends to one side and pushes the frame out of square.'] : []),
          ],
        },
      };
    }
    case 'dowel': {
      const { diameter: d, length: L } = dowelSize(o.T, o.postDepth);
      const n = fixingCount('dowel', o.railWidth);
      return {
        cut: {
          markingOut: [
            'Cut the rails square to their shoulder length: there are no tenons, so the rail length is the opening width.',
            'Mark the face side of every piece. The dowel jig is always pressed against the face side, so the holes in both pieces end up the same distance from the face.',
            `Hold each rail end against its stile, face sides up, and draw a pencil line across both at each of the ${n} dowel positions. These are the lines the jig lines up with.`,
          ],
          how: [
            `Fit a ${d} mm brad-point bit and set the depth stop so each hole is ${L / 2 + 1} mm deep (allow for the thickness of the jig).`,
            'Clamp the jig on the rail end, line its mark up with your pencil line, and drill. Do the matching hole in the stile edge the same way.',
            'Blow or vacuum the chips out of every hole so the dowels go fully home.',
          ],
          checks: [
            `Dry fit with ${d} × ${L} mm dowels: the faces should be flush and the joint should close with no gap.`,
            CHECK.squareCorner,
          ],
          safety: [SAFETY.drill],
          mistakes: [
            'Putting the jig against the back face on one piece and the front on the other, which leaves a step at the joint.',
            `Holes too deep let the dowel sink in; too shallow and the joint will not close. Keep to ${L / 2 + 1} mm each side.`,
            'Drilling into the wrong edge of a stile. Lay the frame out on the bench and mark each joint (A-A, B-B) before you drill.',
          ],
        },
        assemble: {
          how: [
            dryFit,
            lay,
            'Put glue in the holes with a thin stick or a dowel glue bottle, and a little on the end grain. Tap the dowels into the rail ends first.',
            'Bring the stiles on, then pull each joint closed with a sash cramp across it, on scrap blocks.',
            'Check the diagonals and flatness straight away, then leave it cramped for at least an hour.',
          ],
          checks: [CHECK.diagonals(`the ${frame}`), CHECK.flat(`the ${frame}`), CHECK.flushFaces],
          safety: [SAFETY.glue],
          mistakes: [
            'Gluing only the dowel: it soaks up the glue and swells. Glue the holes.',
            'Waiting too long between gluing and cramping: the dowels swell and the joints will not close. Have everything ready first.',
          ],
        },
      };
    }
    case 'pocket-screw': {
      const L = pocketScrewLength(o.T);
      const n = fixingCount('pocket-screw', o.railWidth);
      return {
        cut: {
          markingOut: [
            'Cut the rails square to their shoulder length: there are no tenons, so the rail length is the opening width.',
            'Mark the back (hidden) face of every rail with a cross. Pocket holes only ever go in that face.',
            `Mark ${n} hole position${n > 1 ? 's' : ''} at each rail end, spaced evenly across the width and at least 10 mm in from each edge.`,
          ],
          how: [
            `Set the pocket-hole jig and the collar on the stepped bit for ${o.T} mm material (the jig instructions show where).`,
            'Clamp the rail in the jig, back face up, and drill each pocket hole until the collar touches the jig.',
          ],
          checks: ['The hole should come out in the middle of the rail end, not near a face. If it breaks out, the jig setting is wrong for the thickness.'],
          safety: [SAFETY.drill],
          mistakes: [
            'Drilling the show face by mistake. Check for your cross before every hole.',
            'Using the wrong thickness setting, so the screw point bursts out of the face of the stile.',
          ],
        },
        assemble: {
          how: [
            dryFit,
            'Put a little glue on the rail end.',
            'Clamp the joint flat across the face with a face clamp (or clamp both pieces to the bench) so the faces are flush and cannot slip.',
            `Drive the ${L} mm pocket screws with the drill clutch on a low setting. Stop as soon as the head seats.`,
          ],
          checks: [CHECK.flushFaces, CHECK.diagonals(`the ${frame}`)],
          safety: [SAFETY.glue],
          mistakes: [
            'Driving without clamping: the screw pulls the rail sideways and leaves a step at the joint.',
            'Over-tightening strips the thread in the end grain. Set the clutch low.',
            'Fine-thread screws in softwood: use coarse-thread pocket screws for pine and plywood.',
          ],
        },
      };
    }
    case 'screw': {
      const { gauge: g, length: S, counterbore: cb } = throughScrewSize(o.T, o.postDepth);
      const n = fixingCount('screw', o.railWidth);
      return {
        cut: {
          markingOut: [
            'Cut the rails square to their shoulder length: there are no tenons, so the rail length is the opening width.',
            `On the outside edge of each stile, square across the middle of each rail position and mark ${n} screw centres along it, on the centre line of the thickness.`,
          ],
          how: [
            `Drill a 10 mm counterbore ${cb} mm deep at each mark (for the plug), then a ${g} mm clearance hole through the rest of the stile.`,
            `Hold the rail in place and drill a smaller pilot hole (about ${Math.max(2, g - 1.5)} mm) into the rail end through the clearance hole, so it lines up exactly.`,
          ],
          checks: [CHECK.squareCorner],
          safety: [SAFETY.drill],
          mistakes: [
            'Skipping the pilot hole: the screw splits the rail end.',
            'Screws too close to the rail edge, where they can break out. Keep them in the middle of the rail.',
          ],
        },
        assemble: {
          how: [
            dryFit,
            'Brush glue on the rail end grain, cramp the joint closed with a sash cramp and drive the screws.',
            'Glue a plug into each counterbore with its grain running the same way as the stile. Once dry, saw it off with a flush-cut saw and plane or sand it flush.',
          ],
          checks: [CHECK.diagonals(`the ${frame}`), CHECK.flushFaces],
          safety: [SAFETY.glue],
          mistakes: [
            `Using screws shorter than ${S} mm: they will not reach far enough into the rail to hold.`,
            'Plugs with the grain across the stile stand out after painting. Line the grain up.',
          ],
        },
      };
    }
  }
}

// ── Sheet carcass joints (top / bottom / shelves between the sides) ─────────

/** Beginner guidance for fixing a sheet panel of thickness `tb` between sides of thickness `t`. */
export function carcassJoinGuide(method: ButtMethod, tb: number, t: number): Omit<StepGuide, 'why'> {
  switch (method) {
    case 'dowel': {
      const { diameter: d, length: L } = dowelSize(tb, t);
      return {
        markingOut: [
          'Lay a side flat, inside face up. Mark a line square across it where the top face of the panel will sit, from the bottom end.',
          'Stand the panel on its edge against that line and mark dowel positions across both at once: about 50 mm in from the front and back, then every 150 mm or so.',
        ],
        how: [
          `Drill ${d} mm holes ${L / 2 + 1} mm deep into the panel ends and the matching holes into the face of the sides, with the jig against the same (front) edge each time.`,
          `Glue the holes, tap in ${d} × ${L} mm dowels, bring the sides on and pull the joints closed with sash cramps.`,
        ],
        mistakes: [
          `Drilling right through the side. Set the depth stop to ${L / 2 + 1} mm and test it on scrap first: the side is only ${t} mm thick.`,
          'Measuring hole positions from the back edge on one part and the front on the other. Always register from the front edge.',
        ],
      };
    }
    case 'pocket-screw': {
      const L = pocketScrewLength(tb);
      return {
        markingOut: ['Mark the hidden face of each panel (underneath for a bottom, on top for a top), and hole positions about 50 mm from front and back, then every 150 mm or so.'],
        how: [
          `Set the pocket-hole jig for ${tb} mm material and drill the pocket holes into the hidden face at both ends.`,
          `Clamp the panel in place against its line on the side, faces flush at the front, and drive ${L} mm pocket screws with a little glue on the edge.`,
        ],
        mistakes: ['Drilling the pocket holes in the face that will show.', 'Not clamping the panel to its line before driving, so it creeps out of position.'],
      };
    }
    case 'screw': {
      const { gauge: g, length: S } = throughScrewSize(tb, t);
      return {
        markingOut: ['On the outside of each side, mark a line where the middle of the panel thickness will be, and screw positions along it about 50 mm from each end, then every 150 mm or so.'],
        how: [
          `Drill clearance holes through the side and countersink them, then hold the panel in place and pilot-drill into its edge. Sheet edges split easily, so do not skip the pilot.`,
          `Glue the edge, then drive ${g} × ${S} mm screws.`,
        ],
        mistakes: ['Screwing too close to the end of the panel, which splits it. Keep at least 40 mm in.', 'Missing the middle of the panel edge, so the screw bursts out of a face. Mark the line carefully.'],
      };
    }
  }
}

/** Merge guide parts, keeping each list in order and skipping empties. */
export function guide(why: string, ...parts: Partial<Omit<StepGuide, 'why'>>[]): StepGuide {
  const out: StepGuide = { why, how: [] };
  for (const p of parts) {
    for (const k of ['how', 'markingOut', 'checks', 'safety', 'mistakes'] as const) {
      const items = (p[k] ?? []).filter(Boolean);
      if (!items.length) continue;
      out[k] = [...new Set([...(out[k] ?? []), ...items])];
    }
  }
  return out;
}
