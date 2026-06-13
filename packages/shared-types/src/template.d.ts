export interface TemplateInput {
    key: string;
    label: string;
    unit: string;
    default: number;
}
export interface TemplateSelect {
    key: string;
    label: string;
    options: {
        value: string;
        label: string;
    }[];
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
//# sourceMappingURL=template.d.ts.map