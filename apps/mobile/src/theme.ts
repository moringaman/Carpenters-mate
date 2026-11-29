import { Platform } from 'react-native';
import { colors as baseColors, gradients, spacing, typography, radii, shadows, componentTokens } from '@carpenters-mate/shared-types/design-tokens';

/**
 * Android draws an elevation shadow *through* a translucent background, which shows up as a
 * grey box inside every glass card. There the glass tints are made opaque (warm white) so the
 * soft shadows still work; iOS and web keep the real translucency.
 */
const colors = Platform.OS === 'android'
  ? { ...baseColors, card: '#FBF9F7', glass: '#FBF9F7', glassStrong: '#FFFFFF', glassMuted: '#F8F4F0', input: '#FFFFFF' }
  : baseColors;

export interface Theme {
  colors: typeof colors;
  gradients: typeof gradients;
  spacing: typeof spacing;
  typography: typeof typography;
  radii: typeof radii;
  shadows: typeof shadows;
  components: typeof componentTokens;
}

const theme: Theme = Object.freeze({ colors, gradients, spacing, typography, radii, shadows, components: componentTokens });

export const createTheme = (): Theme => theme;
export const useTheme = (): Theme => theme;
export { colors, gradients, spacing, typography, radii, shadows, componentTokens };
export default theme;
