export interface TemplateInput {
  key: string;
  label: string;
  unit: string;
  default: number;
  /** Shop-standard size most people leave alone: shown under "Advanced". */
  advanced?: boolean;
  /** Smallest sensible value (inclusive). */
  min?: number;
  /** Largest sensible value (inclusive). */
  max?: number;
  /** Short explanation shown under the field. */
  hint?: string;
}

export interface TemplateSelect {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  default: string;
}

export interface BaseTemplate {
  id: string;
  name: string;
  description: string;
  inputs: TemplateInput[];
  selects?: TemplateSelect[];
  defaults: Record<string, number>;
}
