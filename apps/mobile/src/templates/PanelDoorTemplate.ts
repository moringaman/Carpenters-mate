import { BaseTemplate } from "../types";

export const PanelDoorTemplate: BaseTemplate = {
  id: "panel_door_4_panel",
  name: "4-Panel Internal Door",
  description: "Traditional raised-and-fielded panel door",
  inputs: [
    { key: "H", label: "Height", unit: "mm", default: 1981 },
    { key: "W", label: "Width", unit: "mm", default: 762 },
    { key: "D", label: "Thickness", unit: "mm", default: 35 },
    { key: "panelCount", label: "Panels", unit: "qty", default: 4 },
  ],
  selects: [
    {
      key: "woodSpecies",
      label: "Wood Species",
      options: [
        { value: "pine", label: "Pine" },
        { value: "oak", label: "Oak" },
        { value: "mahogany", label: "Mahogany" },
      ],
      default: "pine",
    },
  ],
  defaults: {
    stileWidth: 44,
    railWidth: 44,
    panelRaising: 6,
    panelDepth: 12,
    tongueSize: 6,
    glueLap: 3,
  },
};
