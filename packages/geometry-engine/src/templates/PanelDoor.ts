import { Template } from '../Template';
import { BuildResult, CutPart, PartCategory } from '@carpenters-mate/shared-types';

function makePart(id: string, name: string, category: PartCategory, qty: number, length: number, width: number, thickness: number, notes?: string): CutPart {
  return { id, name, category, qty, length, width, thickness, notes };
}

export class PanelDoor implements Template {
  readonly id = 'panel-door';
  readonly name = '4-Panel Internal Door';
  readonly description = 'Traditional raised-and-fielded panel door';
  readonly inputs = [
    { key: 'H', label: 'Height', unit: 'mm', default: 1981 },
    { key: 'W', label: 'Width', unit: 'mm', default: 762 },
    { key: 'D', label: 'Thickness', unit: 'mm', default: 35 },
    { key: 'panelCount', label: 'Panels', unit: 'qty', default: 4 },
  ];
  readonly defaults = {
    stileWidth: 44, railWidth: 44, panelRaising: 6, panelDepth: 12, tongueSize: 6, glueLap: 3,
  };

  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult {
    const { H, W, D, panelCount } = inputs;
    if (!H || H <= 0) throw new Error('H must be positive');
    if (!W || W <= 0) throw new Error('W must be positive');
    const d = this.defaults;
    const { stileWidth, railWidth, panelDepth, tongueSize, glueLap } = d;
    const parts: CutPart[] = [];
    parts.push(makePart('door-stile-l', 'Stiles', 'sheet', 2, H, stileWidth, D || 35, 'Full height, mortised for rails'));
    const railLength = W - stileWidth * 2 + tongueSize * 2;
    if ((panelCount || 4) === 4) {
      parts.push(makePart('door-rail-top', 'Top Rail', 'sheet', 1, railLength, railWidth, D || 35, 'Mortised and tenoned'));
      parts.push(makePart('door-rail-mid-top', 'Upper Middle Rail', 'sheet', 1, railLength, railWidth, D || 35, 'Mortised and tenoned'));
      parts.push(makePart('door-rail-mid-bot', 'Lower Middle Rail', 'sheet', 1, railLength, railWidth, D || 35, 'Mortised and tenoned'));
      parts.push(makePart('door-rail-bottom', 'Bottom Rail', 'sheet', 1, railLength + 20, railWidth + 10, D || 35, 'Extra wide for strength'));
      const panelW = railLength - stileWidth - glueLap * 2;
      const panelH = (H - railWidth * 3) / 2 - glueLap * 2;
      for (let i = 0; i < 4; i++) {
        parts.push(makePart(`door-panel-${i + 1}`, `Panel ${i + 1}`, 'sheet', 1, i < 2 ? panelH : panelH + 10, panelW, panelDepth, i % 2 === 0 ? 'Raised face' : 'Flat back'));
      }
    } else {
      parts.push(makePart('door-rail-top', 'Top Rail', 'sheet', 1, railLength, railWidth, D || 35, 'Mortised and tenoned'));
      parts.push(makePart('door-rail-bottom', 'Bottom Rail', 'sheet', 1, railLength + 20, railWidth * 1.5, D || 35, 'Extra wide for strength'));
      const panelW = railLength - stileWidth - glueLap * 2;
      const panelH = H - railWidth * 2 - glueLap * 2;
      parts.push(makePart('door-panel-1', 'Panel', 'sheet', 1, panelH, panelW, panelDepth, 'Raised both sides'));
    }
    return { templateId: this.id, inputs, selects, defaults: this.defaults, cutList: parts, glass: { height: 0, width: 0, thickness: 0 }, weights: { topSashWeight: 0, bottomSashWeight: 0, totalWeight: 0, counterweightPerSide: 0 } };
  }
}
