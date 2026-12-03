import type { PartCategory } from "./materials";

/**
 * 3D assembly model.
 *
 * Coordinate system (all lengths in mm):
 *  - origin at the bottom-left-front corner of the piece
 *  - +x to the right, +y up, +z towards the back
 *
 * Each part is a rectangular board. In its local frame the board's
 * length runs along local X, width along local Y and thickness along local Z,
 * centred on the origin. `size` is the board's body; end features (tenons,
 * horns) extend beyond it and are added to the cut length. `rotation` (Euler XYZ, degrees — the same order
 * three.js uses) orients the board, and `position` is where its centre sits
 * in world space.
 */
export type Vec3 = [number, number, number];

export type FeatureType =
  | "tenon"
  | "mortise"
  | "rebate"
  | "groove"
  | "housing"
  | "horn"
  | "bevel"
  | "pocket"
  | "hole";

/** Which face of the board a feature is cut into (in the part's local frame). */
export type PartFace =
  | "face" // +Z, the show face
  | "back" // -Z
  | "edge-top" // +Y
  | "edge-bottom" // -Y
  | "end-left" // -X
  | "end-right"; // +X

export interface Feature {
  type: FeatureType;
  face: PartFace;
  /** Size of the cut: length along the face, width across it, depth into it (mm). */
  dims: { length: number; width: number; depth: number };
  /** Distance of the feature's start from the part's local -X end (mm). */
  offset?: number;
  /** Position across the face from the board's centre line (mm), for faces where that matters. */
  across?: number;
  /** For bevels: angle in degrees. */
  angle?: number;
  note?: string;
}

export interface PartInstance {
  /** Unique per physical part, e.g. "cab-side-l". */
  id: string;
  /** Cut-list line this part belongs to; identical parts share a spec id. */
  partSpecId: string;
  /** Display name for this physical part, e.g. "Left side". */
  name: string;
  /** Cut-list line name; defaults to `name`. */
  specName?: string;
  category: PartCategory;
  /** Material key used for colouring and pricing, e.g. "plywood", "pine", "mdf". */
  material: string;
  size: { length: number; width: number; thickness: number };
  /** Centre of the part in world mm. */
  position: Vec3;
  /** Euler XYZ rotation in degrees. */
  rotation: Vec3;
  features: Feature[];
  /** Assembly group, e.g. "carcass", "face-frame", "doors". */
  group: string;
  /** Offset (mm) applied at full explode (slider = 1). */
  explode: Vec3;
  /**
   * Optional second explode stage. When any part has one, the slider's first
   * half applies `explode` (sub-assemblies leave the frame) and the second half
   * adds `explode2` (sub-assemblies come apart into their parts).
   */
  explode2?: Vec3;
  /**
   * Pivots about its own length axis by the viewer's tilt control (e.g. shutter
   * louvres). The model's rotation is the fully open position.
   */
  tilt?: boolean;
  notes?: string;
  /** What to order, when size alone doesn't say it, e.g. "4-20-4 double-glazed sealed unit (28 mm)". */
  spec?: string;
}

export type JointType =
  | "housing"
  | "dowel"
  | "screw"
  | "pocket-screw"
  | "mortise-tenon"
  | "glue-pin"
  | "shelf-pin"
  | "hinge"
  | "rebate"
  | "glazing"
  | "sash-cord"
  | "louvre-pin"
  | "staple"
  | "groove"
  | "runner"
  | "clip";

/**
 * How a frame or carcass corner is held together; a plan picks one per kind
 * of corner. Mortise and tenon adds tenons to the rail ends (longer cut
 * length); the others are butt joints, so rails are cut to their shoulder
 * length and the fixings (dowels or screws) are listed as hardware.
 */
export type JoinMethod = "mortise-tenon" | "dowel" | "pocket-screw" | "screw";

export interface Joint {
  id: string;
  type: JointType;
  parts: [string, string];
  /** Joint-specific dimensions, e.g. { diameter: 8, length: 30, count: 3 }. */
  dims: Record<string, number>;
  /** Hardware part ids (dowels, screws) that make this joint and sit in both parts. */
  fixings?: string[];
  note?: string;
}

export interface Dimension {
  from: Vec3;
  to: Vec3;
  label: string;
  /**
   * Where the dimension line is drawn, as an offset (mm) from the two measured
   * points. Extension lines join the points to the line, as on a drawing.
   * Without one the line runs straight between the points.
   */
  offset?: Vec3;
  /** Part the dimension belongs to: it moves with that part as the model explodes and hides with it. */
  partId?: string;
  /** Explode slider range it shows in (0 = together … 1 = fully exploded). Default: always. */
  range?: ExplodeRange;
}

/**
 * Part of the explode slider, [from, to] in 0..1, over which an annotation is
 * shown, e.g. [0, 0.1] for "with the model together". Annotations fade in and
 * out at the ends.
 */
export type ExplodeRange = [number, number];

/** A labelled pointer to a part, joint or feature of the model. */
export interface Callout {
  id: string;
  /** Point the leader line touches (world mm, model assembled). */
  at: Vec3;
  /** Short name, e.g. "Parting bead". */
  label: string;
  /** One line of detail, e.g. "22 × 10, sits in an 8 mm groove". */
  detail?: string;
  /** Part the callout points at: it moves with that part as the model explodes and hides with it. */
  partId?: string;
  range?: ExplodeRange;
}

/** Measurements and labels the 3D viewer can switch on over the whole model. */
export interface ModelAnnotations {
  dimensions: Dimension[];
  callouts: Callout[];
}

export type CameraPreset = "front" | "back" | "top" | "iso" | "detail";

/**
 * The beginner's version of a step: what to do in plain words and why, so
 * someone who has not made one before can follow it. The short `tip` stays
 * as the expert summary.
 */
export interface StepGuide {
  /** Why this step matters, in a sentence or two. */
  why: string;
  /** What to do, in order. */
  how: string[];
  /** How to mark the cuts or positions before cutting or drilling. */
  markingOut?: string[];
  /** How to check the work is square, flat and fits before moving on. */
  checks?: string[];
  safety?: string[];
  /** Mistakes people often make here, and how to avoid them. */
  mistakes?: string[];
}

/** A trade word used in a step, with its meaning in plain English. */
export interface GlossaryTerm {
  term: string;
  meaning: string;
}

export interface BuildStep {
  n: number;
  title: string;
  /** Part instance ids that first appear in this step. */
  adds: string[];
  /** Joint ids made in this step. */
  joints: string[];
  dimensions: Dimension[];
  tools: string[];
  tip?: string;
  camera: CameraPreset;
  /** World point (mm) the camera looks at, e.g. a joint for a "detail" close-up. Defaults to the model centre. */
  focus?: Vec3;
  /** Plain-language detail for beginners. */
  guide?: StepGuide;
  /** Trade words the step uses, explained. */
  terms?: GlossaryTerm[];
}

export interface AssemblyModel {
  templateId: string;
  overall: { width: number; height: number; depth: number };
  parts: PartInstance[];
  joints: Joint[];
  steps: BuildStep[];
  /** Things to know and do before step 1 (shown in beginner mode). */
  beforeYouStart?: string[];
  /** Measurements and labelled callouts for the viewer's Measurements and Labels toggles. */
  annotations?: ModelAnnotations;
}
