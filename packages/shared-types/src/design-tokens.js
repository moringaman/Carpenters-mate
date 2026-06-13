"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.componentTokens = exports.shadows = exports.radii = exports.typography = exports.spacing = exports.colors = void 0;
// Colors — craft/workshop aesthetic: warm wood tones + clean neutrals
exports.colors = {
    // Primary — deep timber oak
    primary: { 50: '#FDF6EE', 100: '#F7E4C8', 200: '#EFC88F', 300: '#E4A84A', 400: '#C8892A', 500: '#9E6820', 600: '#7A4F18', 700: '#5C3A12', 800: '#3D260C', 900: '#1E1206' },
    // Neutral — stone grey
    neutral: { 0: '#FFFFFF', 50: '#F8F7F5', 100: '#EEECEA', 200: '#D8D4CE', 300: '#B8B2A8', 400: '#918A7E', 500: '#6B6358', 600: '#504A40', 700: '#3A342C', 800: '#231E18', 900: '#0E0B08' },
    // Semantic
    success: { light: '#E8F5E9', DEFAULT: '#2E7D32', dark: '#1B5E20' },
    warning: { light: '#FFF8E1', DEFAULT: '#F57F17', dark: '#E65100' },
    error: { light: '#FFEBEE', DEFAULT: '#C62828', dark: '#7F0000' },
    info: { light: '#E3F2FD', DEFAULT: '#1565C0', dark: '#0D47A1' },
    // UI semantic colors (for T9/T10 completion)
    background: '#F8F7F5',
    backgroundWarm: '#FDF6EE',
    surface: '#FFFFFF',
    card: '#FFFFFF',
    cardBorder: '#D8D4CE',
    border: '#D8D4CE',
    inputBorder: '#B8B2A8',
    text: '#0E0B08',
    textSecondary: '#504A40',
    textLight: '#918A7E',
    accent: '#9E6820',
    primaryDark: '#5C3A12',
};
// Spacing — 4px base grid
exports.spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, '2xl': 48, '3xl': 64 };
// Typography
exports.typography = {
    fontFamily: { ui: "System", mono: "Courier New" },
    fontSize: { xs: 12, sm: 14, md: 16, lg: 18, xl: 20, '2xl': 24, '3xl': 32, display: 48 },
    fontWeight: { regular: '400', medium: '500', semibold: '600', bold: '700' },
    lineHeight: { tight: 1.2, normal: 1.5, relaxed: 1.75 },
};
// Radii
exports.radii = { none: 0, sm: 4, md: 8, lg: 12, xl: 16, full: 9999 };
// Shadows (elevation)
exports.shadows = {
    none: { shadowColor: 'transparent', shadowOffset: { width: 0, height: 0 }, shadowOpacity: 0, shadowRadius: 0, elevation: 0 },
    sm: { shadowColor: '#0E0B08', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 2, elevation: 2 },
    md: { shadowColor: '#0E0B08', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 4 },
    lg: { shadowColor: '#0E0B08', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.16, shadowRadius: 12, elevation: 8 },
    card: { shadowColor: '#0E0B08', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.12, shadowRadius: 6, elevation: 4 },
    button: { shadowColor: '#0E0B08', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 2, elevation: 2 },
};
// Component tokens
exports.componentTokens = {
    buttonHeight: { sm: 32, md: 44, lg: 52 },
    inputHeight: { sm: 36, md: 48, lg: 56 },
    iconSize: { sm: 16, md: 20, lg: 24 },
    cardPadding: 16,
};
//# sourceMappingURL=design-tokens.js.map