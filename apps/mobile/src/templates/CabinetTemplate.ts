import { BaseTemplate } from "../types";

export const CabinetTemplate: BaseTemplate = {
  id: "cabinet_face_frame",
  name: "Face-Frame Cabinet",
  description: "Kitchen cabinet with doors and adjustable shelves",
  inputs: [
    { key: "H", label: "Height", unit: "mm", default: 720 },
    { key: "W", label: "Width", unit: "mm", default: 600 },
    { key: "D", label: "Depth", unit: "mm", default: 580 },
    { key: "timberThickness", label: "Side Thickness", unit: "mm", default: 18 },
    { key: "shelfCount", label: "Shelves", unit: "qty", default: 2 },
  ],
  selects: [
    {
      key: "doors",
      label: "Doors",
      options: [
        { value: "single", label: "Single" },
        { value: "double", label: "Double" },
        { value: "none", label: "Open" },
      ],
      default: "double",
    },
    {
      key: "woodSpecies",
      label: "Wood Species",
      options: [
        { value: "pine", label: "Pine" },
        { value: "oak", label: "Oak" },
        { value: "sapele", label: "Sapele" },
        { value: "mdf", label: "MDF" },
      ],
      default: "pine",
    },
  ],
  defaults: {
    topBottomThickness: 18,
    backThickness: 6,
    shelfThickness: 18,
    stileWidth: 50,
    railWidth: 50,
    doorGap: 2,
    kickHeight: 100,
  },
};
