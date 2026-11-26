import { AssemblyModel, BuildResult, TemplateInput, TemplateSelect } from '@carpenters-mate/shared-types';

export interface Template {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly inputs: TemplateInput[];
  readonly selects?: TemplateSelect[];
  readonly defaults: Record<string, number>;
  build(inputs: Record<string, number>, selects: Record<string, string>): BuildResult;
  /** Optional 3D assembly model: every physical part placed in space, plus joints and build steps. */
  model?(inputs: Record<string, number>, selects: Record<string, string>): AssemblyModel;
}
