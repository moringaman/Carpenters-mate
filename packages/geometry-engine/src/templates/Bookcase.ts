import { Template } from '../Template';
import { BuildResult, CutPart, PartCategory } from '@carpenters-mate/shared-types';

function makePart(id: string, name: string, category: PartCategory, qty: number, length: number, width: number, thickness: number, notes?: string): CutPart {
  return { id, name, category, qty, length, width, thickness, notes };
}

export class Bookcase implements Template {
  readonly id = 'bookcase';
  readonly name = 'Face-Frame Bookcase';
  readonly description = 'Traditional construction with skirt, platform & facia';
  readonly inputs = [
    { key: 'H', label: 'Overall Height', unit: 'mm', default: 1800 },
    { key: 'W', label: 'Width', unit: 'mm', default: 900 },
    { key: 'D', label: 'Depth', unit: 'mm', default: 300 },
    { key: 'timberThickness', label: 'Side Thickness', unit: 'mm', default: 25 },
    { key: 'skirtHeight', label: 'Skirt Height', unit: 'mm', default: 150 },
    { key: 'platformHeight', label: 'Platform Height', unit: 'mm', default: 50 },
    { key: 'shelfCount', label: 'Shelves', unit: 'qty', default: 4 },
  ];
  readonly defaults = {
    topBottomThickness: 25, shelfThickness: 25, railWidth: 40,
    stileWidth: 40, backPanelThickness: 6, faciaThickness: 12,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const { H, W, D, timberThickness, skirtHeight, platformHeight, shelfCount } = inputs;
    if (!H || H <= 0) throw new Error('H must be positive');
    if (!W || W <= 0) throw new Error('W must be positive');
    const d = this.defaults;
    const { topBottomThickness, shelfThickness, railWidth, stileWidth, backPanelThickness, faciaThickness } = d;
    const facia = selects?.facia || 'full';
    const caseHeight = H - (skirtHeight || 150) - (platformHeight || 50);
    const parts: CutPart[] = [];
    parts.push(makePart('case-side-l', 'Side Panels', 'sheet', 2, caseHeight, D, timberThickness, 'Full height sides'));
    parts.push(makePart('case-top', 'Top', 'sheet', 1, W - timberThickness * 2, D, topBottomThickness, 'Bears into sides'));
    parts.push(makePart('case-bottom', 'Bottom', 'sheet', 1, W - timberThickness * 2, D, topBottomThickness, 'Sits on platform'));
    parts.push(makePart('case-back', 'Back Panel', 'sheet', 1, caseHeight - topBottomThickness, W - timberThickness * 2, backPanelThickness, 'Dado\'d into sides'));
    parts.push(makePart('face-stile', 'Face Frame Stiles', 'sheet', 2, caseHeight - (skirtHeight || 150), railWidth, timberThickness, 'Vertical face frame'));
    parts.push(makePart('face-rail-top', 'Top Rail', 'sheet', 1, W - stileWidth * 2, railWidth, timberThickness, 'Face frame top'));
    parts.push(makePart('face-rail-bottom', 'Bottom Rail', 'sheet', 1, W - stileWidth * 2, railWidth + (skirtHeight || 150), timberThickness, 'Combined with skirt'));
    for (let i = 0; i < (shelfCount || 4); i++) {
      parts.push(makePart(`shelf-${i + 1}`, `Shelf ${i + 1}`, 'sheet', 1, W - timberThickness * 2 - railWidth * 2, D - 3, shelfThickness, i === 0 || i === (shelfCount || 4) - 1 ? 'Fixed' : 'Adjustable'));
    }
    parts.push(makePart('skirt-front', 'Skirt/Kickboard', 'sheet', 1, W, (skirtHeight || 150) - 10, timberThickness, 'Bottom rail with toe kick recess'));
    parts.push(makePart('skirt-side', 'Skirt Side', 'sheet', 2, (skirtHeight || 150) - 10, 50, timberThickness, 'Toe kick returns'));
    parts.push(makePart('platform-front', 'Platform Base', 'sheet', 1, W, platformHeight || 50, 25, 'Recessed for adjustable feet'));
    parts.push(makePart('platform-side', 'Platform Side', 'sheet', 2, platformHeight || 50, D, 25, 'Supports case'));
    if (facia === 'full' || facia === 'top') {
      parts.push(makePart('facia-top', 'Top Facia', 'sheet', 1, W + 10, 30, faciaThickness, 'Front edge trim'));
    }
    if (facia === 'full') {
      parts.push(makePart('facia-shelf', 'Shelf Edging', 'sheet', shelfCount || 4, W - stileWidth * 2 - railWidth * 2 + 20, 25, faciaThickness, 'Rear edge banding'));
    }
    return { templateId: this.id, inputs, selects, defaults: this.defaults, cutList: parts, glass: { height: 0, width: 0, thickness: 0 }, weights: { topSashWeight: 0, bottomSashWeight: 0, totalWeight: 0, counterweightPerSide: 0 } };
  }
}
