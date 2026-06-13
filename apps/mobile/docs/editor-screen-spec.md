# Editor Screen Layout Specification

This document specifies the layout and behavior of the Editor screen in the Carpenter's Mate mobile app, replacing the current inline-styled implementation with a structured, component-driven approach referencing `packages/shared-types/src/design-tokens.ts`.

## 1. Overall Layout Structure

The Editor screen follows a structured flow from top to bottom (or left to right on larger screens):

1.  **Template Selector:** Segmented control at the top.
2.  **Input Area:** Scrollable list of grouped inputs.
3.  **Preview Area:** SVG diagram showing the current configuration.
4.  **Bottom Bar:** Fixed action area for calculation.

### Responsive Behavior

-   **Mobile (Portrait):** Stacked layout. Template Selector -> Input Area -> Preview Area -> Bottom Bar.
-   **Tablet (Landscape):** Split layout.
    -   Left Column (40% width): Template Selector + Input Area.
    -   Right Column (60% width): Preview Area.
    -   Bottom Bar spans full width or is anchored to the left column.

## 2. Template Selector

-   **Component:** Segmented Control (or horizontal `TabBar`).
-   **Options:**
    1.  Box Sash
    2.  Bookcase
    3.  Cabinet
    4.  Panel Door
-   **Behavior:** Selecting a template updates the available inputs and the SVG preview.
-   **Empty State:** If no template is selected (e.g., initial load without a default), display the `EmptyState` component with a prompt to "Select a template to begin".

## 3. Input Area

Inputs are grouped logically using the `SectionHeader` component.

### Groups

1.  **Overall Dimensions:**
    -   Height (H)
    -   Width (W)
    -   *Uses `DimensionInput` component.*
2.  **Timber:**
    -   Sash Thickness (`timberThickness`)
    -   Box Lining Thickness (`boxLiningThickness`)
    -   *Uses `DimensionInput` component.*
3.  **Defaults (Collapsible):**
    -   Contains advanced settings (e.g., stile width, rail width, rebate depth).
    -   Initially collapsed to reduce visual clutter.
    -   *Uses `DimensionInput` component.*

### Behavior

-   **Live Update:** Input changes trigger a debounced (200ms) update to the SVG preview and calculated values.

## 4. SVG Preview Area

The preview area provides a visual representation of the selected template and current dimensions.

-   **Container:** Uses the `Card` component (variant: 'bordered' or 'default') with a background of `colors.backgroundWarm`.
-   **Box Sash Specifics:**
    -   Shows the outer frame outline.
    -   Shows sash positions (top and bottom).
    -   Highlights the glass area.
-   **Annotations:**
    -   Dimension lines with arrows indicating width and height.
    -   Text labels showing the current values in mm (e.g., "1200mm").
    -   Text color: `colors.textSecondary`.
    -   Line color: `colors.border` or `colors.primary[300]`.

## 5. Bottom Bar

A fixed area at the bottom of the screen for the primary action.

-   **Container:** Background `colors.surface`, Top Border `colors.border`, Padding `spacing.md` (16px).
-   **Action Button:**
    -   Uses the `Button` component.
    -   Variant: 'primary'.
    -   Size: 'lg'.
    -   Label: "Calculate".
-   **Behavior:** Pressing the button navigates to the Result screen, passing the current configuration (template ID, inputs, selects, defaults, cut list, glass, weights).

## 6. Design Tokens Integration

-   **Background:** Screen background uses `colors.background`.
-   **Typography:** Section titles use `typography.fontWeight.bold` and `colors.textLight`. Input labels use `colors.textSecondary`.
-   **Spacing:** Consistent use of `spacing.md` (16px) and `spacing.lg` (24px) between sections.
-   **Shadows:** The bottom bar and preview card utilize `shadows.sm` or `shadows.md` for elevation.
