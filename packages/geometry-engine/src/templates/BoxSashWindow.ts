import { Template } from '../Template';
import { BuildResult, CutPart, PartCategory, woodSpeciesOptions } from '@carpenters-mate/shared-types';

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

const GLASS_DENSITY = 2500;
const DEFAULT_SPECIES = 'pine';

/** Density (kg/m³) of the selected species; falls back to pine. */
export function speciesDensity(species?: string): number {
  const found = woodSpeciesOptions.find((s) => s.value === species);
  return (found ?? woodSpeciesOptions.find((s) => s.value === DEFAULT_SPECIES)!).density;
}

export class BoxSashWindow implements Template {
  readonly id = 'box-sash';
  readonly name = 'Box Sash Window';
  readonly description = 'Traditional box sash window with weighted sashes';
  readonly inputs = [
    { key: 'H', label: 'Overall Height', unit: 'mm', default: 1200 },
    { key: 'W', label: 'Overall Width', unit: 'mm', default: 900 },
    { key: 'timberThickness', label: 'Timber Thickness', unit: 'mm', default: 44 },
    { key: 'boxLiningThickness', label: 'Box Lining Thickness', unit: 'mm', default: 18 },
  ];
  readonly selects = [
    {
      key: 'species',
      label: 'Timber Species',
      options: woodSpeciesOptions.map(({ value, label }) => ({ value, label })),
      default: DEFAULT_SPECIES,
    },
  ];
  readonly defaults = {
    stileWidth: 44,
    railWidth: 44,
    meetingRailOverlap: 12,
    tenonLength: 38,
    rebateDepth: 12,
    clearance: 3,
    cillHeight: 150,
    weightPocketWidth: 75,
    pulleyGap: 6,
    headHeight: 100,
    hornLength: 75,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const { H, W, timberThickness, boxLiningThickness } = inputs;
    if (!H || H <= 0) throw new Error('H must be positive');
    if (!W || W <= 0) throw new Error('W must be positive');
    if (!timberThickness || timberThickness <= 0) throw new Error('timberThickness must be positive');

    const d = this.defaults;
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
    } = d;

    const parts: CutPart[] = [];

    const sashHeight = (H - cillHeight) / 2 + meetingRailOverlap / 2;
    const sashWidth = W - boxLiningThickness * 2 - pulleyGap * 2;
    const glassHeight = sashHeight - railWidth * 2 + rebateDepth * 2 - clearance;
    const glassWidth = sashWidth - stileWidth * 2 + rebateDepth * 2 - clearance;

    // Box frame parts
    parts.push(
      makePart(
        'box-pulley-stile-l',
        'Pulley Stiles (Box)',
        'sheet',
        2,
        H - cillHeight,
        weightPocketWidth + timberThickness,
        boxLiningThickness,
        'Routed for weights'
      )
    );

    parts.push(
      makePart(
        'box-head',
        'Head',
        'sheet',
        1,
        W + boxLiningThickness * 2,
        headHeight,
        boxLiningThickness,
        'Top of box frame'
      )
    );

    parts.push(
      makePart(
        'box-cill',
        'Outer Cill',
        'sheet',
        1,
        W + boxLiningThickness * 2 + 50,
        cillHeight + 15,
        boxLiningThickness + 15,
        'Sloped 15° to shed water'
      )
    );

    parts.push(
      makePart(
        'box-lining-int',
        'Inner Linings',
        'sheet',
        4,
        H - cillHeight + 20,
        100,
        boxLiningThickness,
        'Creates weight pocket'
      )
    );

    parts.push(
      makePart(
        'box-lining-ext',
        'External Linings',
        'sheet',
        4,
        H - cillHeight + 20,
        80,
        boxLiningThickness,
        'Face of box frame'
      )
    );

    // Top sash parts
    parts.push(
      makePart(
        'sash-top-stile-l',
        'Top Sash Stiles',
        'solid',
        2,
        sashHeight + hornLength,
        stileWidth,
        timberThickness
      )
    );

    parts.push(
      makePart(
        'sash-top-rail-t',
        'Top Sash Top Rail',
        'solid',
        1,
        sashWidth - stileWidth * 2 + tenonLength * 2,
        railWidth,
        timberThickness
      )
    );

    parts.push(
      makePart(
        'sash-top-rail-b',
        'Top Sash Bottom Rail (Meeting)',
        'solid',
        1,
        sashWidth - stileWidth * 2 + tenonLength * 2,
        railWidth + meetingRailOverlap,
        timberThickness
      )
    );

    // Bottom sash parts
    parts.push(
      makePart(
        'sash-bot-stile-l',
        'Bottom Sash Stiles',
        'solid',
        2,
        sashHeight + hornLength,
        stileWidth,
        timberThickness
      )
    );

    parts.push(
      makePart(
        'sash-bot-rail-t',
        'Bottom Sash Top Rail (Meeting)',
        'solid',
        1,
        sashWidth - stileWidth * 2 + tenonLength * 2,
        railWidth + meetingRailOverlap,
        timberThickness
      )
    );

    parts.push(
      makePart(
        'sash-bot-rail-b',
        'Bottom Sash Bottom Rail',
        'solid',
        1,
        sashWidth - stileWidth * 2 + tenonLength * 2,
        railWidth,
        timberThickness
      )
    );

    // Glass
    parts.push(
      makePart('glass-top', 'Top Sash Glass', 'glass', 1, glassHeight, glassWidth, 4)
    );

    parts.push(
      makePart('glass-bot', 'Bottom Sash Glass', 'glass', 1, glassHeight, glassWidth, 4)
    );

    // Calculate weights
    const solidParts = parts.filter((p) => p.category === 'solid');
    const topSashSolid = solidParts.filter((p) => p.id.startsWith('sash-top'));
    const botSashSolid = solidParts.filter((p) => p.id.startsWith('sash-bot'));

    const calcWeight = (ps: CutPart[], density: number) =>
      ps.reduce((sum, p) => sum + (p.length * p.width * p.thickness * p.qty * density) / 1e9, 0);

    const density = speciesDensity(selects?.species);
    const glassWeight = (glassHeight * glassWidth * 4 * GLASS_DENSITY) / 1e9;
    const topSashWeight = calcWeight(topSashSolid, density) + glassWeight;
    const bottomSashWeight = calcWeight(botSashSolid, density) + glassWeight;
    const totalWeight = topSashWeight + bottomSashWeight;

    return {
      templateId: this.id,
      inputs,
      selects,
      defaults: this.defaults,
      cutList: parts,
      glass: { height: glassHeight, width: glassWidth, thickness: 4 },
      weights: {
        topSashWeight,
        bottomSashWeight,
        totalWeight,
        counterweightPerSide: totalWeight / 2,
      },
    };
  }
}
