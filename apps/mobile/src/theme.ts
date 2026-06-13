import { colors, spacing, typography, radii, shadows, componentTokens } from '@carpenters-mate/shared-types/design-tokens';

export interface Theme {
  colors: typeof colors;
  spacing: typeof spacing;
  typography: typeof typography;
  radii: typeof radii;
  shadows: typeof shadows;
  components: typeof componentTokens;
}

const theme: Theme = Object.freeze({ colors, spacing, typography, radii, shadows, components: componentTokens });

export const createTheme = (): Theme => theme;
export const useTheme = (): Theme => theme;
export { colors, spacing, typography, radii, shadows, componentTokens };
export default theme;
