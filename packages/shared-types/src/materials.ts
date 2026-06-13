export type PartCategory = "sheet" | "solid" | "glass" | "hardware";
export type SheetMaterial = "mdf" | "plywood";
export type SolidMaterial = "redwood" | "whitewood";
export type TimberCategory = SheetMaterial | SolidMaterial;

export type WoodSpecies = "pine" | "oak" | "sapele" | "accoya";

export const woodSpeciesOptions: { value: WoodSpecies; label: string; density: number }[] = [
  { value: "pine", label: "Pine", density: 510 },
  { value: "oak", label: "Oak", density: 750 },
  { value: "sapele", label: "Sapele", density: 640 },
  { value: "accoya", label: "Accoya", density: 350 },
];
