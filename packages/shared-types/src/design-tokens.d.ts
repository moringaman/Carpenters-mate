export declare const colors: {
    readonly primary: {
        readonly 50: "#FDF6EE";
        readonly 100: "#F7E4C8";
        readonly 200: "#EFC88F";
        readonly 300: "#E4A84A";
        readonly 400: "#C8892A";
        readonly 500: "#9E6820";
        readonly 600: "#7A4F18";
        readonly 700: "#5C3A12";
        readonly 800: "#3D260C";
        readonly 900: "#1E1206";
    };
    readonly neutral: {
        readonly 0: "#FFFFFF";
        readonly 50: "#F8F7F5";
        readonly 100: "#EEECEA";
        readonly 200: "#D8D4CE";
        readonly 300: "#B8B2A8";
        readonly 400: "#918A7E";
        readonly 500: "#6B6358";
        readonly 600: "#504A40";
        readonly 700: "#3A342C";
        readonly 800: "#231E18";
        readonly 900: "#0E0B08";
    };
    readonly success: {
        readonly light: "#E8F5E9";
        readonly DEFAULT: "#2E7D32";
        readonly dark: "#1B5E20";
    };
    readonly warning: {
        readonly light: "#FFF8E1";
        readonly DEFAULT: "#F57F17";
        readonly dark: "#E65100";
    };
    readonly error: {
        readonly light: "#FFEBEE";
        readonly DEFAULT: "#C62828";
        readonly dark: "#7F0000";
    };
    readonly info: {
        readonly light: "#E3F2FD";
        readonly DEFAULT: "#1565C0";
        readonly dark: "#0D47A1";
    };
    readonly background: "#F8F7F5";
    readonly backgroundWarm: "#FDF6EE";
    readonly surface: "#FFFFFF";
    readonly card: "#FFFFFF";
    readonly cardBorder: "#D8D4CE";
    readonly border: "#D8D4CE";
    readonly inputBorder: "#B8B2A8";
    readonly text: "#0E0B08";
    readonly textSecondary: "#504A40";
    readonly textLight: "#918A7E";
    readonly accent: "#9E6820";
    readonly primaryDark: "#5C3A12";
};
export declare const spacing: {
    readonly xs: 4;
    readonly sm: 8;
    readonly md: 16;
    readonly lg: 24;
    readonly xl: 32;
    readonly '2xl': 48;
    readonly '3xl': 64;
};
export declare const typography: {
    readonly fontFamily: {
        readonly ui: "System";
        readonly mono: "Courier New";
    };
    readonly fontSize: {
        readonly xs: 12;
        readonly sm: 14;
        readonly md: 16;
        readonly lg: 18;
        readonly xl: 20;
        readonly '2xl': 24;
        readonly '3xl': 32;
        readonly display: 48;
    };
    readonly fontWeight: {
        readonly regular: "400";
        readonly medium: "500";
        readonly semibold: "600";
        readonly bold: "700";
    };
    readonly lineHeight: {
        readonly tight: 1.2;
        readonly normal: 1.5;
        readonly relaxed: 1.75;
    };
};
export declare const radii: {
    readonly none: 0;
    readonly sm: 4;
    readonly md: 8;
    readonly lg: 12;
    readonly xl: 16;
    readonly full: 9999;
};
export declare const shadows: {
    readonly none: {
        readonly shadowColor: "transparent";
        readonly shadowOffset: {
            readonly width: 0;
            readonly height: 0;
        };
        readonly shadowOpacity: 0;
        readonly shadowRadius: 0;
        readonly elevation: 0;
    };
    readonly sm: {
        readonly shadowColor: "#0E0B08";
        readonly shadowOffset: {
            readonly width: 0;
            readonly height: 1;
        };
        readonly shadowOpacity: 0.08;
        readonly shadowRadius: 2;
        readonly elevation: 2;
    };
    readonly md: {
        readonly shadowColor: "#0E0B08";
        readonly shadowOffset: {
            readonly width: 0;
            readonly height: 2;
        };
        readonly shadowOpacity: 0.12;
        readonly shadowRadius: 6;
        readonly elevation: 4;
    };
    readonly lg: {
        readonly shadowColor: "#0E0B08";
        readonly shadowOffset: {
            readonly width: 0;
            readonly height: 4;
        };
        readonly shadowOpacity: 0.16;
        readonly shadowRadius: 12;
        readonly elevation: 8;
    };
    readonly card: {
        readonly shadowColor: "#0E0B08";
        readonly shadowOffset: {
            readonly width: 0;
            readonly height: 2;
        };
        readonly shadowOpacity: 0.12;
        readonly shadowRadius: 6;
        readonly elevation: 4;
    };
    readonly button: {
        readonly shadowColor: "#0E0B08";
        readonly shadowOffset: {
            readonly width: 0;
            readonly height: 1;
        };
        readonly shadowOpacity: 0.08;
        readonly shadowRadius: 2;
        readonly elevation: 2;
    };
};
export declare const componentTokens: {
    readonly buttonHeight: {
        readonly sm: 32;
        readonly md: 44;
        readonly lg: 52;
    };
    readonly inputHeight: {
        readonly sm: 36;
        readonly md: 48;
        readonly lg: 56;
    };
    readonly iconSize: {
        readonly sm: 16;
        readonly md: 20;
        readonly lg: 24;
    };
    readonly cardPadding: 16;
};
export type Colors = typeof colors;
export type Spacing = typeof spacing;
export type Typography = typeof typography;
//# sourceMappingURL=design-tokens.d.ts.map