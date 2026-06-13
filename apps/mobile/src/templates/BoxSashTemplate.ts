import { BaseTemplate } from "../types";

export const BoxSashTemplate: BaseTemplate = {
  id: "box_sash_pro",
  name: "Pro Box Sash Window",
  description: "Traditional double-hung with box frame, weights & cill",
  inputs: [
    { key: "H", label: "Opening Height", unit: "mm", default: 1200 },
    { key: "W", label: "Opening Width", unit: "mm", default: 800 },
    { key: "timberThickness", label: "Sash Thickness", unit: "mm", default: 44 },
    { key: "boxLiningThickness", label: "Box Lining Thickness", unit: "mm", default: 20 },
  ],
  selects: [
    {
      key: "woodSpecies",
      label: "Wood Species",
      options: [
        { value: "pine", label: "Pine" },
        { value: "oak", label: "Oak" },
        { value: "sapele", label: "Sapele" },
        { value: "accoya", label: "Accoya" },
      ],
      default: "pine",
    },
  ],
  defaults: {
    stileWidth: 50,
    railWidth: 50,
    meetingRailOverlap: 25,
    tenonLength: 40,
    rebateDepth: 10,
    clearance: 2,
    cillHeight: 70,
    weightPocketWidth: 50,
    pulleyGap: 5,
    headHeight: 40,
    glassThickness: 4,
    hornLength: 20,
  },
};
