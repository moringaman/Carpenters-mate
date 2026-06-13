import { BaseTemplate } from "../types";

export const BookcaseTemplate: BaseTemplate = {
  id: "bookcase_face_frame",
  name: "Face-Frame Bookcase",
  description: "Traditional construction with skirt, platform & facia",
  inputs: [
    { key: "H", label: "Overall Height", unit: "mm", default: 1800 },
    { key: "W", label: "Width", unit: "mm", default: 900 },
    { key: "D", label: "Depth", unit: "mm", default: 300 },
    { key: "timberThickness", label: "Side Thickness", unit: "mm", default: 25 },
    { key: "skirtHeight", label: "Skirt/Kickboard Height", unit: "mm", default: 150 },
    { key: "platformHeight", label: "Platform Height", unit: "mm", default: 50 },
    { key: "shelfCount", label: "Shelves", unit: "qty", default: 4 },
  ],
  selects: [
    {
      key: "facia",
      label: "Facia",
      options: [
        { value: "none", label: "None" },
        { value: "full", label: "Full" },
        { value: "top", label: "Top Only" },
      ],
      default: "full",
    },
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
    topBottomThickness: 25,
    shelfThickness: 25,
    railWidth: 40,
    stileWidth: 40,
    backPanelThickness: 6,
    faciaThickness: 12,
    shelfPinHoleSpacing: 32,
  },
};
