# Tablet Layout Specification

This document specifies responsive breakpoint behaviour and tablet-specific layouts for the Carpenter's Mate mobile app. All layouts reference components from `component-catalog.md` and design tokens from `packages/shared-types/src/design-tokens.ts`.

## 1. Breakpoint Definition

| Device   | Width Condition                       | Layout Behaviour    |
|----------|---------------------------------------|---------------------|
| Mobile   | `width < 768`                         | Single-column stack |
| Tablet   | `width >= 768`                        | Two-column split    |

### Hook: `useIsTablet`

**Location:** `apps/mobile/src/hooks/useLayout.ts`

```typescript
import { useWindowDimensions } from 'react-native';

export function useIsTablet(): { isTablet: boolean; width: number; height: number } {
  const { width, height } = useWindowDimensions();
  return {
    isTablet: width >= 768,
    width,
    height,
  };
}
```

- **Re-renders** on orientation change or window resize (Expo handles this automatically via `useWindowDimensions`)
- **Portrait tablet only** — no landscape support in v2

---

## 2. Editor Screen (Tablet Layout)

### Two-Column Split

```
┌──────────────────────────┬────────────────────────────────┐
│  Left Panel (40%)        │  Right Panel (60%)             │
│  ─────────────────────   │  ──────────────────────────    │
│  Template Selector       │                                │
│  ─────────────────────   │        SVG Preview             │
│  Input Group: Dimensions │      (fills full height)       │
│  Input Group: Timber     │                                │
│  Input Group: Defaults   │                                │
│  (scrollable)            │                                │
├──────────────────────────┴────────────────────────────────┤
│            Bottom Bar (full width)                        │
└───────────────────────────────────────────────────────────┘
```

### Panel Specs

| Element          | Mobile                  | Tablet                                     |
|------------------|-------------------------|--------------------------------------------|
| Layout direction | `column`                | `row`                                      |
| Left panel width | 100%                    | `flex: 0.4` (40%)                          |
| Right panel width| Hidden                  | `flex: 0.6` (60%)                          |
| Divider          | None                    | 1px vertical, `colors.neutral[200]`        |
| Bottom bar       | Full width, fixed bottom| Full width, spans both columns             |
| SVG Preview      | Below inputs            | Right panel, fills available height        |

### Left Panel

- Scrollable via `ScrollView`
- Contains: `TabBar` (template selector) + all `InputField`/`DimensionInput` groups
- Padding: `spacing.md` (16px) on all sides
- Background: `colors.background`

### Right Panel

- Non-scrollable — SVG fills the panel
- Background: `colors.backgroundWarm`
- SVG container: `Card` (variant: `bordered`), fills panel minus `spacing.md` padding
- Panel only renders when `isTablet === true`

### Divider

- Width: 1px
- Color: `colors.neutral[200]`
- Height: `'100%'` (fills between top of panels and bottom bar)

### Bottom Bar

- Identical to mobile — `Button` (variant: `primary`, size: `lg`, label: "Calculate")
- `position: absolute`, `bottom: 0`, `left: 0`, `right: 0` (or use `SafeAreaView` padding)
- Background `colors.surface`, Top Border `colors.border`, Padding `spacing.md`

### Implementation Pattern

```typescript
const { isTablet } = useIsTablet();

return (
  <View style={{ flex: 1 }}>
    <View style={{ flex: 1, flexDirection: isTablet ? 'row' : 'column' }}>
      {/* Left panel: inputs */}
      <ScrollView style={{ flex: isTablet ? 0.4 : 1 }}>
        <TemplateSelector />
        <InputGroups />
      </ScrollView>

      {/* Divider (tablet only) */}
      {isTablet && (
        <View style={{ width: 1, backgroundColor: colors.neutral[200] }} />
      )}

      {/* Right panel: SVG preview (tablet only) */}
      {isTablet && (
        <View style={{ flex: 0.6 }}>
          <SVGPreview fillContainer />
        </View>
      )}
    </View>

    {/* Bottom bar */}
    <View style={styles.bottomBar}>
      <Button variant="primary" size="lg" onPress={handleCalculate}>
        Calculate
      </Button>
    </View>
  </View>
);
```

---

## 3. Result Screen (Tablet Layout)

### Two-Column Split

```
┌──────────────────────┬──────────────────────────────────────┐
│  Left Panel (35%)    │  Right Panel (65%)                   │
│  ────────────────    │  ──────────────────────────────────  │
│  Tab Bar (vertical)  │                                      │
│  ─ Cut List          │       Tab Content (scrollable)       │
│  ─ Glass             │                                      │
│  ─ Weights           │                                      │
│  ─ Cost              │                                      │
└──────────────────────┴──────────────────────────────────────┘
```

### Panel Specs

| Element              | Mobile                      | Tablet                               |
|----------------------|-----------------------------|--------------------------------------|
| Layout direction     | `column`                    | `row`                                |
| Tab bar orientation  | Horizontal (top)            | Vertical (left panel, stacked)       |
| Left panel width     | Full width tab bar only     | `flex: 0.35`                         |
| Right panel width    | Full width content          | `flex: 0.65`                         |
| Divider              | None                        | 1px vertical, `colors.neutral[200]`  |

### Vertical Tab Bar (Tablet)

- `TabBar` rendered in vertical orientation — each tab is a full-width row in the left panel
- Active tab: Left border `colors.primary[500]`, width 3px (instead of bottom border)
- Tab label: Left-aligned, `typography.fontSize.md`, `typography.fontWeight.semibold`
- Tab item padding: `spacing.md` vertical, `spacing.lg` horizontal
- Background: `colors.surface`

### Cut List + Glass Two-Column Grid (Tablet)

When both `cut-list` and `glass` tabs have data, the right panel can optionally render them side-by-side:

```
┌──────────────────────────┬───────────────────────┐
│  Cut List (FlatList)     │  Glass (Card)          │
│  (full height, scrollable│  (top-aligned, fixed)  │
└──────────────────────────┴───────────────────────┘
```

- Left column: `flex: 0.6` — Cut List FlatList
- Right column: `flex: 0.4` — Glass Card (top-aligned)
- Gap: `spacing.md` (16px) between columns
- This two-column layout only applies on tablet when both data sets are present

---

## 4. Typography Scaling

On tablet, all font sizes are multiplied by `1.2` to improve readability on larger screens.

| Token                       | Mobile | Tablet  |
|-----------------------------|--------|---------|
| `typography.fontSize.xs`    | 10px   | 12px    |
| `typography.fontSize.sm`    | 12px   | 14.4px  |
| `typography.fontSize.md`    | 14px   | 16.8px  |
| `typography.fontSize.lg`    | 16px   | 19.2px  |
| `typography.fontSize.xl`    | 20px   | 24px    |
| `typography.fontSize.2xl`   | 24px   | 28.8px  |

### Scaling Helper

```typescript
export function useScaledFontSize(base: number): number {
  const { isTablet } = useIsTablet();
  return isTablet ? base * 1.2 : base;
}
```

---

## 5. SVG Preview (Tablet)

The SVG preview on tablet has enhanced behaviour compared to mobile:

| Feature                | Mobile                       | Tablet                                    |
|------------------------|------------------------------|-------------------------------------------|
| Canvas size            | Fixed height (e.g., 240px)   | Fills right panel completely              |
| Tap-to-edit            | Not available                | Tap dimension annotation → focus input    |
| Annotation font size   | `typography.fontSize.sm`     | `typography.fontSize.sm * 1.2`            |
| Dimension line weight  | 1px                          | 1.5px                                     |

### Tap-to-Edit Behaviour

- Each dimension annotation in the SVG is a touchable region
- Tapping an annotation calls `onAnnotationPress(fieldId: string)`
- The Editor's left panel scrolls to and focuses the corresponding `DimensionInput`
- Visual feedback: annotation highlights with `colors.primary[300]` background on press

---

## 6. Minimum Touch Targets

All interactive elements on tablet must meet the minimum touch target size:

- **Minimum:** 44pt × 44pt (matches `componentTokens.buttonHeight.md = 44`)
- Button sizes: `sm` (32px height) — add vertical padding to reach 44pt touch area on tablet
- Tab items: Minimum 44pt height in both horizontal and vertical orientations

---

## 7. Navigation

- Stack navigator is unchanged — no sidebar navigation in v2
- Portrait tablet only — landscape is out of scope for v2
- `useIsTablet` hook drives all layout branches; no separate navigator or screen is needed

---

## 8. Constraints and Non-Goals (v2)

| Item                          | Status                                |
|-------------------------------|---------------------------------------|
| Landscape orientation         | Out of scope — portrait only          |
| Sidebar/drawer navigation     | Out of scope — stack navigator only   |
| Foldable device support       | Out of scope                          |
| iPad multitasking (split view)| Out of scope                          |
