import type { TemplateInput } from '@carpenters-mate/shared-types';

/** A value outside its sensible range. `key` names the input so a form can show the message beside it. */
export class InputError extends Error {
  constructor(readonly key: string, message: string) {
    super(message);
    this.name = 'InputError';
  }
}

export type InputProblem = { key: string; message: string };

const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

/** Message for one value, or null when it is fine. */
export function checkInput(input: TemplateInput, value: number | undefined): string | null {
  const unit = input.unit === 'qty' ? '' : ` ${input.unit}`;
  if (value === undefined || value === null || !Number.isFinite(value)) return `${input.label}: enter a number`;
  if (input.min !== undefined && input.max !== undefined && (value < input.min || value > input.max)) {
    return `${input.label} must be between ${fmt(input.min)} and ${fmt(input.max)}${unit} (got ${fmt(value)})`;
  }
  if (input.min !== undefined && value < input.min) return `${input.label} must be at least ${fmt(input.min)}${unit} (got ${fmt(value)})`;
  if (input.max !== undefined && value > input.max) return `${input.label} must be at most ${fmt(input.max)}${unit} (got ${fmt(value)})`;
  return null;
}

/** Every out-of-range value in `values` (missing values take their default and are fine). */
export function validateInputs(inputs: TemplateInput[], values: Record<string, number>): InputProblem[] {
  const out: InputProblem[] = [];
  for (const i of inputs) {
    const msg = checkInput(i, values[i.key] ?? i.default);
    if (msg) out.push({ key: i.key, message: msg });
  }
  return out;
}

/**
 * Fill missing values with their defaults and check every range.
 * Throws an InputError naming the first bad input.
 */
export function resolveInputs(inputs: TemplateInput[], values: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...values };
  for (const i of inputs) if (out[i.key] === undefined || out[i.key] === null) out[i.key] = i.default;
  const [first] = validateInputs(inputs, out);
  if (first) throw new InputError(first.key, first.message);
  return out;
}

/** The advanced inputs' default values, keyed by input key. */
export function advancedDefaults(inputs: TemplateInput[]): Record<string, number> {
  return Object.fromEntries(inputs.filter((i) => i.advanced).map((i) => [i.key, i.default]));
}

/** The advanced values actually used: `values` where given, else defaults. */
export function pickAdvanced(inputs: TemplateInput[], values: Record<string, number>): Record<string, number> {
  return Object.fromEntries(inputs.filter((i) => i.advanced).map((i) => [i.key, values[i.key] ?? i.default]));
}
