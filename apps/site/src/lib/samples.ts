import {
  Bookcase,
  BoxSashWindow,
  Cabinet,
  KitchenBaseUnit,
  PanelDoor,
  PlantationShutter,
} from '@carpenters-mate/geometry-engine';
import type { Template } from '@carpenters-mate/geometry-engine';
import type { AssemblyModel, BuildResult, CutPart } from '@carpenters-mate/shared-types';

/**
 * The free sample plans: popular designs at one fixed, common UK size.
 * Every number on a sample page comes from the same geometry engine the app
 * uses, run at build time, so the site and the app always agree.
 */
export interface SampleDef {
  slug: string;
  title: string;
  /** One line for cards and meta descriptions. */
  summary: string;
  /** What this design is and who it suits; a short paragraph. */
  intro: string;
  /** Short size label, e.g. "600 × 720 × 560 mm". */
  sizeLabel: string;
  /** Imperial or trade name for the size, where people use one. */
  sizeNote?: string;
  skill: 'Beginner' | 'Intermediate' | 'Advanced';
  audience: string;
  template: Template;
  inputs: Record<string, number>;
  selects: Record<string, string>;
  /** What the app adds for this design (custom sizes etc.). */
  appExtras: string[];
  /** Search phrases this page should answer. */
  keywords: string[];
}

export const SAMPLES: SampleDef[] = [
  {
    slug: 'kitchen-base-unit-600',
    title: '600 mm kitchen base unit',
    summary: 'A UK standard 600 mm single-door base unit on legs, with a shelf and plinth.',
    intro:
      'The most common cupboard in a British kitchen: a 720 mm high carcass on adjustable legs, 560 mm deep to suit a 600 mm worktop, with one full-overlay door on concealed hinges. A good first sheet-material project, and the size every kitchen run is built from.',
    sizeLabel: '600 × 720 × 560 mm',
    sizeNote: '720 mm carcass, 150 mm legs, 38 mm worktop: 908 mm to the top',
    skill: 'Beginner',
    audience: 'DIY and fitters',
    template: new KitchenBaseUnit(),
    inputs: { W: 600, H: 720, D: 560, timberThickness: 18, legHeight: 150, shelfCount: 1 },
    selects: { unitType: 'door', doors: 'auto', plinth: 'yes', carcassJoints: 'dowel' },
    appExtras: ['Any width from 300 to 1200 mm', 'Drawer-line, 3-drawer pan and sink units', 'Single or pair of doors', 'Dowel, pocket-screw or screwed carcass'],
    keywords: ['kitchen base unit plans', '600mm base unit cut list', 'diy kitchen carcass'],
  },
  {
    slug: 'georgian-box-sash-window-6-over-6',
    title: 'Georgian 6-over-6 box sash window',
    summary: 'A traditional weighted box sash with Georgian glazing bars, single glazed in pine.',
    intro:
      'A pair of sliding sashes hung on cords and counterweights in a timber box frame, with six panes over six. The plan covers the box, pulley stiles, beads, both sashes with their horns and mortise and tenon corners, glazing bars, glass sizes and sash weights.',
    sizeLabel: '900 × 1500 mm',
    sizeNote: 'Overall frame size, about 2′11″ × 4′11″',
    skill: 'Advanced',
    audience: 'Joiners and restorers',
    template: new BoxSashWindow(),
    inputs: { W: 900, H: 1500, timberThickness: 44, boxLiningThickness: 18 },
    selects: { species: 'pine', joints: 'mortise-tenon', glazing: 'single', pattern: '6-6' },
    appExtras: ['Your exact opening size', 'Double, slimline and triple glazing', '1-over-1, 2-over-2, Edwardian and marginal bars', 'Oak, sapele and Accoya, with sash weights for each'],
    keywords: ['box sash window plans', 'georgian sash window cut list', 'how to make a sash window'],
  },
  {
    slug: 'four-panel-door',
    title: '4-panel door',
    summary: 'A traditional framed door with four raised-and-fielded panels, 1981 × 762 mm.',
    intro:
      'The classic Victorian four-panel door: stiles, rails and a muntin joined with mortise and tenons, with fielded panels floating in grooves. Sized to the standard UK 2′6″ × 6′6″ internal opening.',
    sizeLabel: '1981 × 762 × 35 mm',
    sizeNote: '6′6″ × 2′6″, the standard UK internal door',
    skill: 'Intermediate',
    audience: 'Joiners and keen DIY',
    template: new PanelDoor(),
    inputs: { H: 1981, W: 762, D: 35 },
    selects: { panels: '4', species: 'pine' },
    appExtras: ['Any height, width and thickness', '1, 2, 4 or 6 panels', 'Oak, sapele and Accoya'],
    keywords: ['4 panel door plans', 'how to make a panel door', 'victorian door cut list'],
  },
  {
    slug: 'bookcase-1800',
    title: 'Face-frame bookcase',
    summary: 'A 1800 mm tall built-in style bookcase with skirt, platform, facia and four shelves.',
    intro:
      'A traditional bookcase built like fitted furniture: a carcass on a platform, skirting across the front, a face frame and a facia across the top and shelf edges. Fits an alcove or stands on its own.',
    sizeLabel: '900 × 1800 × 300 mm',
    sizeNote: 'Four adjustable shelves',
    skill: 'Beginner',
    audience: 'DIY and fitters',
    template: new Bookcase(),
    inputs: { H: 1800, W: 900, D: 300, timberThickness: 25, skirtHeight: 150, platformHeight: 50, shelfCount: 4 },
    selects: { facia: 'full', carcassJoints: 'dowel', frameJoints: 'pocket-screw' },
    appExtras: ['Your alcove width, height and depth', 'Up to 12 shelves', 'Skirt, platform and facia options', 'Choice of carcass and frame joints'],
    keywords: ['alcove bookcase plans', 'built in bookcase cut list', 'diy bookshelf plans'],
  },
  {
    slug: 'face-frame-cabinet',
    title: 'Face-frame cabinet',
    summary: 'A 600 mm wide cabinet with a face frame, a pair of doors and two shelves.',
    intro:
      'A sheet-material carcass with a solid timber face frame and a pair of doors, the way American-style and Shaker cabinets are built. Good for utility rooms, alcoves and freestanding storage.',
    sizeLabel: '600 × 720 × 580 mm',
    skill: 'Beginner',
    audience: 'DIY and fitters',
    template: new Cabinet(),
    inputs: { H: 720, W: 600, D: 580, timberThickness: 18, shelfCount: 2 },
    selects: { doors: 'double', carcassJoints: 'dowel', frameJoints: 'pocket-screw' },
    appExtras: ['Any size up to 2400 mm tall', 'Single, double or no doors', 'Up to 10 shelves', 'Choice of carcass and frame joints'],
    keywords: ['cabinet plans', 'face frame cabinet cut list', 'shaker cabinet plans'],
  },
  {
    slug: 'plantation-shutters-double',
    title: 'Double plantation shutters',
    summary: 'A pair of louvred shutters on an L-frame for a 1200 × 1500 mm window recess.',
    intro:
      'Two shutter panels with 89 mm tilting louvres, hung in an L-frame that fits inside the window recess. The plan covers the frame, stiles, rails, every louvre and its pins, and the hanging.',
    sizeLabel: '1200 × 1500 mm recess',
    sizeNote: '89 mm louvres, L-frame, front tilt rod',
    skill: 'Intermediate',
    audience: 'Joiners and keen DIY',
    template: new PlantationShutter(),
    inputs: { W: 1200, H: 1500 },
    selects: { layout: 'double', louvre: '89', frame: 'L-frame', tilt: 'front', joints: 'mortise-tenon', species: 'pine' },
    appExtras: ['Your exact recess size', 'Single, double or bi-fold', '63, 76, 89 or 114 mm louvres', 'L-frame, Z-frame or none; hidden tilt'],
    keywords: ['plantation shutter plans', 'diy shutters cut list', 'how to make louvre shutters'],
  },
];

export interface Sample extends SampleDef {
  model: AssemblyModel;
  result: BuildResult;
}

/** Run the engine for every sample. Throws at build time if a sample's sizes are out of range. */
export function loadSamples(): Sample[] {
  return SAMPLES.map((s) => {
    const model = s.template.model!(s.inputs, s.selects);
    const result = s.template.build(s.inputs, s.selects);
    return { ...s, model, result };
  });
}

export function getSample(slug: string): Sample {
  const s = loadSamples().find((x) => x.slug === slug);
  if (!s) throw new Error(`No sample ${slug}`);
  return s;
}

/** Just what the browser viewer needs: parts, explode offsets and step order. Keeps page weight down. */
export function viewerModel(model: AssemblyModel) {
  return {
    overall: model.overall,
    parts: model.parts.map((p) => ({
      id: p.id, name: p.name, material: p.material, size: p.size, position: p.position, rotation: p.rotation,
      features: p.features.map((f) => ({ type: f.type, face: f.face, dims: f.dims, offset: f.offset, across: f.across })),
      explode: p.explode, explode2: p.explode2, tilt: p.tilt, category: p.category,
    })),
    steps: model.steps.map((s) => ({ n: s.n, title: s.title, adds: s.adds, camera: s.camera, focus: s.focus })),
  };
}
export type ViewerModel = ReturnType<typeof viewerModel>;

export const CATEGORY_LABEL: Record<CutPart['category'], string> = {
  solid: 'Solid timber',
  sheet: 'Sheet material',
  glass: 'Glass',
  hardware: 'Hardware and fixings',
};

export function groupCutList(cutList: CutPart[]) {
  const order: CutPart['category'][] = ['solid', 'sheet', 'glass', 'hardware'];
  return order
    .map((c) => ({ category: c, label: CATEGORY_LABEL[c], parts: cutList.filter((p) => p.category === c) }))
    .filter((g) => g.parts.length);
}

export function stats(s: Sample) {
  const timber = s.result.cutList.filter((p) => p.category === 'solid' || p.category === 'sheet');
  const pieces = timber.reduce((n, p) => n + p.qty, 0);
  const tools = new Set(s.model.steps.flatMap((x) => x.tools));
  return { parts: s.model.parts.length, pieces, steps: s.model.steps.length, tools: [...tools] };
}
