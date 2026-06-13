import { CutPart, GlassResult, WeightResult, PartCategory } from "../types";

const GLASS_DENSITY = 2500;

function makePart(
  id: string,
  name: string,
  category: PartCategory,
  qty: number,
  length: number,
  width: number,
  thickness: number,
  notes?: string
): CutPart {
  return { id, name, category, qty, length, width, thickness, notes };
}

export function calculateCutList(
  inputs: Record<string, number>,
  defaults: Record<string, number>
): CutPart[] {
  const { H, W, timberThickness, boxLiningThickness } = inputs;
  const {
    stileWidth,
    railWidth,
    meetingRailOverlap,
    tenonLength,
    rebateDepth,
    clearance,
    cillHeight,
    weightPocketWidth,
    pulleyGap,
    headHeight,
    hornLength,
  } = defaults;

  const parts: CutPart[] = [];

  const sashHeight = (H - cillHeight) / 2 + meetingRailOverlap / 2;
  const sashWidth = W - (boxLiningThickness * 2) - (pulleyGap * 2);

  const glassHeight = sashHeight - railWidth * 2 + rebateDepth * 2 - clearance;
  const glassWidth = sashWidth - stileWidth * 2 + rebateDepth * 2 - clearance;

  const frameDepth = weightPocketWidth + timberThickness + boxLiningThickness * 2;

  parts.push(
    makePart(
      "box-pulley-stile-l",
      "Pulley Stiles (Box)",
      "sheet",
      2,
      H - cillHeight,
      weightPocketWidth + timberThickness,
      boxLiningThickness,
      "Routed for weights"
    )
  );

  parts.push(
    makePart(
      "box-head",
      "Head",
      "sheet",
      1,
      W + boxLiningThickness * 2,
      headHeight,
      boxLiningThickness,
      "Top of box frame"
    )
  );

  parts.push(
    makePart(
      "box-cill",
      "Outer Cill",
      "sheet",
      1,
      W + boxLiningThickness * 2 + 50,
      cillHeight + 15,
      boxLiningThickness + 15,
      "Sloped 15° to shed water"
    )
  );

  parts.push(
    makePart(
      "box-lining-int",
      "Inner Linings",
      "sheet",
      4,
      H - cillHeight + 20,
      100,
      boxLiningThickness,
      "Creates weight pocket"
    )
  );

  parts.push(
    makePart(
      "box-lining-ext",
      "External Linings",
      "sheet",
      4,
      H - cillHeight + 20,
      80,
      boxLiningThickness,
      "Face of box frame"
    )
  );

  parts.push(
    makePart(
      "sash-top-stile-l",
      "Top Sash Stiles",
      "sheet",
      2,
      sashHeight + hornLength,
      stileWidth,
      timberThickness,
      "With horns"
    )
  );

  parts.push(
    makePart(
      "sash-top-rail-top",
      "Top Rails",
      "sheet",
      2,
      sashWidth - stileWidth * 2 + tenonLength * 2,
      railWidth,
      timberThickness,
      "Mortised for stiles"
    )
  );

  parts.push(
    makePart(
      "sash-bottom-stile-l",
      "Bottom Sash Stiles",
      "sheet",
      2,
      sashHeight + hornLength,
      stileWidth,
      timberThickness,
      "With horns"
    )
  );

  parts.push(
    makePart(
      "sash-bottom-rail-bottom",
      "Bottom Rails",
      "sheet",
      2,
      sashWidth - stileWidth * 2 + tenonLength * 2,
      railWidth + 10,
      timberThickness,
      "Extra width for weight groove"
    )
  );

  parts.push(
    makePart(
      "sash-meeting-rail",
      "Meeting Rails",
      "sheet",
      2,
      sashWidth - stileWidth * 2 + tenonLength * 2,
      meetingRailOverlap + 5,
      timberThickness,
      "Bevel 15° to lock together"
    )
  );

  parts.push(
    makePart(
      "bead-staff",
      "Staff Beads",
      "sheet",
      2,
      sashHeight + 50,
      15,
      15,
      "Holds bottom sash"
    )
  );

  parts.push(
    makePart(
      "bead-parting",
      "Parting Beads",
      "sheet",
      2,
      sashHeight + 50,
      10,
      10,
      "Separates top/bottom sash"
    )
  );

  parts.push(
    makePart(
      "glass-top",
      "Top Sash Glass",
      "glass",
      1,
      glassHeight,
      glassWidth,
      4,
      "4mm Float"
    )
  );

  parts.push(
    makePart(
      "glass-bottom",
      "Bottom Sash Glass",
      "glass",
      1,
      glassHeight,
      glassWidth,
      4,
      "4mm Float"
    )
  );

  parts.push(
    makePart(
      "hw-pulley",
      "Pulleys",
      "hardware",
      4,
      0,
      0,
      0,
      "2 per side, 25kg rating"
    )
  );

  parts.push(
    makePart(
      "hw-cord",
      "Sash Cord",
      "hardware",
      4,
      sashHeight * 2 + 200,
      0,
      0,
      "Per side, extra for tying off"
    )
  );

  parts.push(
    makePart(
      "hw-weight",
      "Lead Weights",
      "hardware",
      2,
      0,
      0,
      0,
      "Calculate by weight"
    )
  );

  return parts;
}

export function calculateGlass(
  inputs: Record<string, number>,
  defaults: Record<string, number>
): GlassResult {
  const { H, W, boxLiningThickness } = inputs;
  const {
    stileWidth,
    railWidth,
    meetingRailOverlap,
    rebateDepth,
    clearance,
    cillHeight,
    pulleyGap,
    glassThickness,
  } = defaults;

  const sashHeight = (H - cillHeight) / 2 + meetingRailOverlap / 2;
  const sashWidth = W - (boxLiningThickness * 2) - (pulleyGap * 2);

  const height = sashHeight - railWidth * 2 + rebateDepth * 2 - clearance;
  const width = sashWidth - stileWidth * 2 + rebateDepth * 2 - clearance;

  return { height, width, thickness: glassThickness };
}

export function calculateSashWeights(
  glass: GlassResult,
  timberThickness: number,
  woodType: string = "pine"
): WeightResult {
  const woodDensityMap: Record<string, number> = {
    oak: 750,
    pine: 510,
    sapele: 640,
    accoya: 350,
  };

  const woodDensity = woodDensityMap[woodType] || 510;

  const glassVolumeM3 =
    (glass.height / 1000) *
    (glass.width / 1000) *
    (glass.thickness / 1000);

  const glassWeight = glassVolumeM3 * GLASS_DENSITY;

  const stileVol = (glass.height / 1000) * 0.05 * (timberThickness / 1000) * 2;
  const railVol = (glass.width / 1000) * 0.05 * (timberThickness / 1000) * 2;
  const timberVolumeM3 = stileVol + railVol;
  const timberWeight = timberVolumeM3 * woodDensity;

  const sashWeight = glassWeight + timberWeight;

  const topSashWeight = sashWeight;
  const bottomSashWeight = sashWeight * 1.15;

  const totalWeight = topSashWeight + bottomSashWeight;

  return {
    topSashWeight: Math.round(topSashWeight * 10) / 10,
    bottomSashWeight: Math.round(bottomSashWeight * 10) / 10,
    totalWeight: Math.round(totalWeight * 10) / 10,
    counterweightPerSide: Math.ceil((bottomSashWeight / 2) * 1.2),
  };
}

export function formatCutListForClipboard(
  cutList: CutPart[],
  glass: GlassResult,
  weights: WeightResult
): string {
  const timber = cutList.filter((p) => p.category === "sheet");
  const hardware = cutList.filter((p) => p.category === "hardware");
  const glassPieces = cutList.filter((p) => p.category === "glass");

  const lines: string[] = [
    "=== TIMBERSCALE: BOX SASH CUT LIST ===",
    "",
    "--- TIMBER ---",
    ...timber.map(
      (p) =>
        `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`
    ),
    "",
    "--- GLASS ---",
    ...glassPieces.map((p) => `  ${p.name}: ${p.length}×${p.width}mm`),
    "",
    "--- WEIGHTS ---",
    `  Bottom sash: ${weights.bottomSashWeight}kg`,
    `  Counterweights needed: ${weights.counterweightPerSide}kg each side`,
    "",
    "Total estimated weight: ${weights.totalWeight}kg",
  ];

  return lines.join("\n");
}

export function calculateBookcaseCutList(
  inputs: Record<string, number>,
  selects: Record<string, string>,
  defaults: Record<string, number>
): CutPart[] {
  const { H, W, D, timberThickness, skirtHeight, platformHeight, shelfCount } = inputs;
  const {
    topBottomThickness,
    shelfThickness,
    railWidth,
    stileWidth,
    backPanelThickness,
    faciaThickness,
  } = defaults;

  const parts: CutPart[] = [];

  const caseHeight = H - skirtHeight - platformHeight;
  const caseWidth = W;
  const caseDepth = D;

  const facia = selects?.facia || "full";

  parts.push(
    makePart(
      "case-side-l",
      "Side Panels",
      "sheet",
      2,
      caseHeight,
      caseDepth,
      timberThickness,
      "Full height sides"
    )
  );

  parts.push(
    makePart(
      "case-top",
      "Top",
      "sheet",
      1,
      W - timberThickness * 2,
      caseDepth,
      topBottomThickness,
      "Bears into sides"
    )
  );

  parts.push(
    makePart(
      "case-bottom",
      "Bottom",
      "sheet",
      1,
      W - timberThickness * 2,
      caseDepth,
      topBottomThickness,
      "Sits on platform"
    )
  );

  parts.push(
    makePart(
      "case-back",
      "Back Panel",
      "sheet",
      1,
      caseHeight - topBottomThickness,
      W - timberThickness * 2,
      backPanelThickness,
      "Dado'd into sides"
    )
  );

  parts.push(
    makePart(
      "face-stile",
      "Face Frame Stiles",
      "sheet",
      2,
      caseHeight - skirtHeight,
      railWidth,
      timberThickness,
      "Vertical face frame"
    )
  );

  parts.push(
    makePart(
      "face-rail-top",
      "Top Rail",
      "sheet",
      1,
      W - stileWidth * 2,
      railWidth,
      timberThickness,
      "Face frame top"
    )
  );

  parts.push(
    makePart(
      "face-rail-bottom",
      "Bottom Rail",
      "sheet",
      1,
      W - stileWidth * 2,
      railWidth + skirtHeight,
      timberThickness,
      "Combined with skirt"
    )
  );

  for (let i = 0; i < shelfCount; i++) {
    parts.push(
      makePart(
        `shelf-${i + 1}`,
        `Shelf ${i + 1}`,
        "sheet",
        1,
        W - timberThickness * 2 - railWidth * 2,
        caseDepth - 3,
        shelfThickness,
        i === 0 || i === shelfCount - 1 ? "Fixed" : "Adjustable"
      )
    );
  }

  parts.push(
    makePart(
      "skirt-front",
      "Skirt/Kickboard",
      "sheet",
      1,
      W,
      skirtHeight - 10,
      timberThickness,
      "Bottom rail with toe kick recess"
    )
  );

  parts.push(
    makePart(
      "skirt-side",
      "Skirt Side",
      "sheet",
      2,
      skirtHeight - 10,
      50,
      timberThickness,
      "Toe kick returns"
    )
  );

  parts.push(
    makePart(
      "platform-front",
      "Platform Base",
      "sheet",
      1,
      W,
      platformHeight,
      25,
      "Recessed for adjustable feet"
    )
  );

  parts.push(
    makePart(
      "platform-side",
      "Platform Side",
      "sheet",
      2,
      platformHeight,
      caseDepth,
      25,
      "Supports case"
    )
  );

  if (facia === "full" || facia === "top") {
    parts.push(
      makePart(
        "facia-top",
        "Top Facia",
        "sheet",
        1,
        W + 10,
        30,
        faciaThickness,
        "Front edge trim"
      )
    );
  }

  if (facia === "full") {
    parts.push(
      makePart(
        "facia-shelf",
        "Shelf Edging",
        "sheet",
        shelfCount,
        W - stileWidth * 2 - railWidth * 2 + 20,
        25,
        faciaThickness,
        "Rear edge banding"
      )
    );
  }

  return parts;
}

export function formatBookcaseCutListForClipboard(
  cutList: CutPart[],
  inputs: Record<string, number>
): string {
  const timber = cutList.filter((p) => p.category === "sheet");

  const lines: string[] = [
    "=== TIMBERSCALE: BOOKCASE CUT LIST ===",
    "",
    `Size: ${inputs.H}mm H × ${inputs.W}mm W × ${inputs.D}mm D`,
    "",
    "--- CASE ---",
    ...timber
      .filter((p) => p.id.startsWith("case-"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
    "",
    "--- FACE FRAME ---",
    ...timber
      .filter((p) => p.id.startsWith("face-"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
    "",
    "--- SHELVES ---",
    ...timber
      .filter((p) => p.id.startsWith("shelf-"))
      .map((p) => `  ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
    "",
    "--- BASE ---",
    ...timber
      .filter((p) => p.id.startsWith("skirt-") || p.id.startsWith("platform-"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
    "",
    "--- FACIA ---",
    ...timber
      .filter((p) => p.id.startsWith("facia-"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
  ];

  return lines.join("\n");
}

export function calculateCabinetCutList(
  inputs: Record<string, number>,
  selects: Record<string, string>,
  defaults: Record<string, number>
): CutPart[] {
  const { H, W, D, timberThickness, shelfCount } = inputs;
  const {
    topBottomThickness,
    backThickness,
    shelfThickness,
    stileWidth,
    railWidth,
    doorGap,
    kickHeight,
  } = defaults;

  const parts: CutPart[] = [];
  const doors = selects?.doors || "double";

  parts.push(
    makePart(
      "cab-side",
      "Side Panels",
      "sheet",
      2,
      H - kickHeight,
      D,
      timberThickness,
      "Full height"
    )
  );

  parts.push(
    makePart(
      "cab-top",
      "Top",
      "sheet",
      1,
      W - timberThickness * 2,
      D,
      topBottomThickness,
      "Bears into sides"
    )
  );

  parts.push(
    makePart(
      "cab-bottom",
      "Bottom",
      "sheet",
      1,
      W - timberThickness * 2,
      D,
      topBottomThickness,
      "With kick recess"
    )
  );

  parts.push(
    makePart(
      "cab-back",
      "Back Panel",
      "sheet",
      1,
      H - kickHeight - topBottomThickness,
      W - timberThickness * 2,
      backThickness,
      "Nailed to back"
    )
  );

  parts.push(
    makePart(
      "cab-stile-l",
      "Face Frame Stiles",
      "sheet",
      2,
      H - kickHeight - railWidth,
      stileWidth,
      timberThickness,
      "Vertical frame"
    )
  );

  parts.push(
    makePart(
      "cab-rail-top",
      "Top Rail",
      "sheet",
      1,
      W - stileWidth * 2,
      railWidth,
      timberThickness,
      "Top of face frame"
    )
  );

  parts.push(
    makePart(
      "cab-rail-bottom",
      "Bottom Rail",
      "sheet",
      1,
      W - stileWidth * 2,
      railWidth + kickHeight,
      timberThickness,
      "Combined with kick"
    )
  );

  for (let i = 0; i < shelfCount; i++) {
    parts.push(
      makePart(
        `cab-shelf-${i + 1}`,
        `Shelf ${i + 1}`,
        "sheet",
        1,
        W - timberThickness * 2 - stileWidth * 2,
        D - backThickness,
        shelfThickness,
        "Adjustable"
      )
    );
  }

  if (doors === "single") {
    parts.push(
      makePart(
        "cab-door",
        "Door",
        "sheet",
        1,
        H - kickHeight - railWidth * 2 - doorGap * 2,
        W - doorGap * 2,
        timberThickness,
        "Hinges pre-bored"
      )
    );
  } else if (doors === "double") {
    parts.push(
      makePart(
        "cab-door-l",
        "Door (Left)",
        "sheet",
        1,
        H - kickHeight - railWidth * 2 - doorGap * 2,
        (W - doorGap * 3) / 2,
        timberThickness,
        "Hinges pre-bored"
      )
    );
    parts.push(
      makePart(
        "cab-door-r",
        "Door (Right)",
        "sheet",
        1,
        H - kickHeight - railWidth * 2 - doorGap * 2,
        (W - doorGap * 3) / 2,
        timberThickness,
        "Hinges pre-bored"
      )
    );
  }

  return parts;
}

export function calculatePanelDoorCutList(
  inputs: Record<string, number>,
  selects: Record<string, string>,
  defaults: Record<string, number>
): CutPart[] {
  const { H, W, D, panelCount } = inputs;
  const {
    stileWidth,
    railWidth,
    panelRaising,
    panelDepth,
    tongueSize,
    glueLap,
  } = defaults;

  const parts: CutPart[] = [];

  parts.push(
    makePart(
      "door-stile-l",
      "Stiles",
      "sheet",
      2,
      H,
      stileWidth,
      D,
      "Full height, mortised for rails"
    )
  );

  const railLength = W - stileWidth * 2 + tongueSize * 2;

  if (panelCount === 4) {
    parts.push(
      makePart(
        "door-rail-top",
        "Top Rail",
        "sheet",
        1,
        railLength,
        railWidth,
        D,
        "Mortised and tenoned"
      )
    );
    parts.push(
      makePart(
        "door-rail-mid-top",
        "Upper Middle Rail",
        "sheet",
        1,
        railLength,
        railWidth,
        D,
        "Mortised and tenoned"
      )
    );
    parts.push(
      makePart(
        "door-rail-mid-bot",
        "Lower Middle Rail",
        "sheet",
        1,
        railLength,
        railWidth,
        D,
        "Mortised and tenoned"
      )
    );
    parts.push(
      makePart(
        "door-rail-bottom",
        "Bottom Rail",
        "sheet",
        1,
        railLength + 20,
        railWidth + 10,
        D,
        "Extra wide for strength"
      )
    );

    const panelW = railLength - stileWidth - glueLap * 2;
    const panelH = (H - railWidth * 3) / 2 - glueLap * 2;

    for (let i = 0; i < 4; i++) {
      parts.push(
        makePart(
          `door-panel-${i + 1}`,
          `Panel ${i + 1}`,
          "sheet",
          1,
          i < 2 ? panelH : panelH + 10,
          panelW,
          panelDepth,
          i % 2 === 0 ? "Raised face" : "Flat back"
        )
      );
    }
  } else {
    parts.push(
      makePart(
        "door-rail-top",
        "Top Rail",
        "sheet",
        1,
        railLength,
        railWidth,
        D,
        "Mortised and tenoned"
      )
    );
    parts.push(
      makePart(
        "door-rail-bottom",
        "Bottom Rail",
        "sheet",
        1,
        railLength + 20,
        railWidth * 1.5,
        D,
        "Extra wide for strength"
      )
    );

    const panelW = railLength - stileWidth - glueLap * 2;
    const panelH = H - railWidth * 2 - glueLap * 2;

    parts.push(
      makePart(
        "door-panel-1",
        "Panel",
        "sheet",
        1,
        panelH,
        panelW,
        panelDepth,
        "Raised both sides"
      )
    );
  }

  return parts;
}

export function formatCabinetCutListForClipboard(
  cutList: CutPart[],
  inputs: Record<string, number>
): string {
  const timber = cutList.filter((p) => p.category === "sheet");

  const lines: string[] = [
    "=== TIMBERSCALE: CABINET CUT LIST ===",
    "",
    `Size: ${inputs.H}mm H × ${inputs.W}mm W × ${inputs.D}mm D`,
    "",
    "--- CASE ---",
    ...timber
      .filter((p) => p.id.startsWith("cab-") && !p.id.includes("door"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
    "",
    "--- DOORS ---",
    ...timber
      .filter((p) => p.id.includes("door"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
  ];

  return lines.join("\n");
}

export function formatPanelDoorCutListForClipboard(
  cutList: CutPart[],
  inputs: Record<string, number>
): string {
  const timber = cutList.filter((p) => p.category === "sheet");

  const lines: string[] = [
    "=== TIMBERSCALE: PANEL DOOR CUT LIST ===",
    "",
    `Size: ${inputs.H}mm H × ${inputs.W}mm W × ${inputs.D}mm D`,
    "",
    "--- FRAME ---",
    ...timber
      .filter((p) => p.id.includes("stile") || p.id.includes("rail"))
      .map((p) => `  ${p.qty}x ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
    "",
    "--- PANELS ---",
    ...timber
      .filter((p) => p.id.includes("panel"))
      .map((p) => `  ${p.name}: ${p.length}×${p.width}×${p.thickness}mm`),
  ];

  return lines.join("\n");
}
