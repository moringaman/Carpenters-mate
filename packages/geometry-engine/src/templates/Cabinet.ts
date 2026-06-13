import { Template } from '../Template';
import { BuildResult, CutPart, PartCategory } from '@carpenters-mate/shared-types';

function makePart(id: string, name: string, category: PartCategory, qty: number, length: number, width: number, thickness: number, notes?: string): CutPart {
  return { id, name, category, qty, length, width, thickness, notes };
}

export class Cabinet implements Template {
  readonly id = 'cabinet';
  readonly name = 'Face-Frame Cabinet';
  readonly description = 'Kitchen cabinet with doors and adjustable shelves';
  readonly inputs = [
    { key: 'H', label: 'Height', unit: 'mm', default: 720 },
    { key: 'W', label: 'Width', unit: 'mm', default: 600 },
    { key: 'D', label: 'Depth', unit: 'mm', default: 580 },
    { key: 'timberThickness', label: 'Side Thickness', unit: 'mm', default: 18 },
    { key: 'shelfCount', label: 'Shelves', unit: 'qty', default: 2 },
  ];
  readonly defaults = {
    topBottomThickness: 18, backThickness: 6, shelfThickness: 18,
    stileWidth: 50, railWidth: 50, doorGap: 2, kickHeight: 100,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const { H, W, D, timberThickness, shelfCount } = inputs;
    if (!H || H <= 0) throw new Error('H must be positive');
    if (!W || W <= 0) throw new Error('W must be positive');
    const d = this.defaults;
    const { topBottomThickness, backThickness, shelfThickness, stileWidth, railWidth, doorGap, kickHeight } = d;
    const doors = selects?.doors || 'double';
    const parts: CutPart[] = [];
    parts.push(makePart('cab-side', 'Side Panels', 'sheet', 2, H - kickHeight, D, timberThickness, 'Full height'));
    parts.push(makePart('cab-top', 'Top', 'sheet', 1, W - timberThickness * 2, D, topBottomThickness, 'Bears into sides'));
    parts.push(makePart('cab-bottom', 'Bottom', 'sheet', 1, W - timberThickness * 2, D, topBottomThickness, 'With kick recess'));
    parts.push(makePart('cab-back', 'Back Panel', 'sheet', 1, H - kickHeight - topBottomThickness, W - timberThickness * 2, backThickness, 'Nailed to back'));
    parts.push(makePart('cab-stile-l', 'Face Frame Stiles', 'sheet', 2, H - kickHeight - railWidth, stileWidth, timberThickness, 'Vertical frame'));
    parts.push(makePart('cab-rail-top', 'Top Rail', 'sheet', 1, W - stileWidth * 2, railWidth, timberThickness, 'Top of face frame'));
    parts.push(makePart('cab-rail-bottom', 'Bottom Rail', 'sheet', 1, W - stileWidth * 2, railWidth + kickHeight, timberThickness, 'Combined with kick'));
    for (let i = 0; i < (shelfCount || 2); i++) {
      parts.push(makePart(`cab-shelf-${i + 1}`, `Shelf ${i + 1}`, 'sheet', 1, W - timberThickness * 2 - stileWidth * 2, D - backThickness, shelfThickness, 'Adjustable'));
    }
    if (doors === 'single') {
      parts.push(makePart('cab-door', 'Door', 'sheet', 1, H - kickHeight - railWidth * 2 - doorGap * 2, W - doorGap * 2, timberThickness, 'Hinges pre-bored'));
    } else if (doors === 'double') {
      parts.push(makePart('cab-door-l', 'Door (Left)', 'sheet', 1, H - kickHeight - railWidth * 2 - doorGap * 2, (W - doorGap * 3) / 2, timberThickness, 'Hinges pre-bored'));
      parts.push(makePart('cab-door-r', 'Door (Right)', 'sheet', 1, H - kickHeight - railWidth * 2 - doorGap * 2, (W - doorGap * 3) / 2, timberThickness, 'Hinges pre-bored'));
    }
    return { templateId: this.id, inputs, selects, defaults: this.defaults, cutList: parts, glass: { height: 0, width: 0, thickness: 0 }, weights: { topSashWeight: 0, bottomSashWeight: 0, totalWeight: 0, counterweightPerSide: 0 } };
  }
}
