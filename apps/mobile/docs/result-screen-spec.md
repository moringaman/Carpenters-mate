# Result Screen Specification

This document specifies the layout and behavior of the Result screen in the Carpenter's Mate mobile app, referencing components from `component-catalog.md` and design tokens from `packages/shared-types/src/design-tokens.ts`.

## Overview

Displays the build result from the geometry engine. Uses 4-tab navigation with progressive disclosure — tabs that have no data are hidden rather than shown empty.

## 1. Overall Layout Structure

The Result screen is composed of three vertical zones:

1. **Top Bar:** Template name + Edit navigation
2. **Tab Bar:** 4-tab horizontal navigation
3. **Content Area:** Scrollable per-tab content

```
┌─────────────────────────────────────────┐
│  [Top Bar] Template Name       [Edit]   │
├─────────────────────────────────────────┤
│  [Tab Bar] Cut List | Glass | Wt | Cost │
├─────────────────────────────────────────┤
│                                         │
│         [Scrollable Content]            │
│                                         │
└─────────────────────────────────────────┘
```

## 2. Top Bar

- **Container:** Background `colors.surface`, Bottom Border `colors.border`, Padding `spacing.md` (16px)
- **Left:** Template name using `SectionHeader` (title only, no action, no count)
- **Right:** `Button` component — variant `ghost`, size `sm`, label "Edit"
- **Behavior:** "Edit" button navigates back to Editor screen with current inputs preserved (passed as route params)
- **Shadow:** `shadows.sm` for subtle elevation above content

## 3. Tab Bar

Uses the `TabBar` component with the following tabs. Tabs are conditionally rendered based on data availability.

| Tab ID     | Label      | Visible Condition                                          |
|------------|------------|------------------------------------------------------------|
| `cut-list` | Cut List   | Always visible                                             |
| `glass`    | Glass      | Only if `glass.height > 0` AND `glass.width > 0`          |
| `weights`  | Weights    | Only if `weights.totalWeight > 0`                          |
| `cost`     | Cost       | Always visible (shows loading/error/empty states as needed)|

- **Default active tab:** `cut-list`
- **Tab switching:** In-screen state only — no navigation change
- **Design Tokens:**
  - Active tab: Border bottom `colors.primary[500]`, width 2px, Text `colors.primary[500]`, `typography.fontWeight.semibold`
  - Inactive tab: Text `colors.textSecondary`, `typography.fontWeight.medium`
  - Container: Background `colors.surface`, Border bottom `colors.border`

## 4. Tab: Cut List

### Structure

- **FlatList** of `CutPart` items grouped by category
- Categories (render order): `solid` → `sheet` → `glass` → `hardware`
- Each group begins with a `SectionHeader` (title = category name, count badge = item count in group)

### Cut Part Row

Each part renders as a `Card` (variant: `default`):

| Element      | Token                                                        |
|--------------|--------------------------------------------------------------|
| Part name    | `typography.fontSize.md`, `typography.fontWeight.semibold`, `colors.text` |
| Dimensions   | `L × W × T mm` format, `typography.fontSize.sm`, `colors.textSecondary` |
| Qty badge    | Background `colors.neutral[200]`, Text `colors.textSecondary`, `radii.full`, `typography.fontSize.xs` |

### Empty State

- Shown when `cutList` array is empty
- Component: `EmptyState`
- Icon: `list-outline` (or equivalent)
- Title: "No cut list generated"
- Description: "Run a calculation to see your cut list"

### Screen Background

- `colors.neutral[50]`

## 5. Tab: Glass

**Visibility:** Hidden (not rendered) if `glass.height === 0` OR `glass.width === 0`.

### Structure

Single `Card` (variant: `elevated`) containing:

| Row Label              | Value Format | Token                                   |
|------------------------|--------------|-----------------------------------------|
| Height                 | `{value} mm` | `typography.fontSize.lg`, `colors.text` |
| Width                  | `{value} mm` | `typography.fontSize.lg`, `colors.text` |
| Thickness              | `{value} mm` | `typography.fontSize.lg`, `colors.text` |

Below the card, a note text block:

- Text: "Allow for rebate depth when ordering"
- Style: `typography.fontSize.sm`, `colors.textSecondary`, italic
- Spacing: Top margin `spacing.sm` (8px)

## 6. Tab: Weights

**Visibility:** Hidden (not rendered) if `weights.totalWeight === 0`.

### Metric Cards

Four `Card` (variant: `default`) components laid out in a 2×2 grid:

| Card Label                 | Data Key                      |
|----------------------------|-------------------------------|
| Top Sash Weight            | `weights.topSashWeight` kg    |
| Bottom Sash Weight         | `weights.bottomSashWeight` kg |
| Total Weight               | `weights.totalWeight` kg      |
| Counterweight Per Side     | `weights.counterweightPerSide` kg |

Each card:
- Label: `typography.fontSize.sm`, `colors.textSecondary`
- Value: `typography.fontSize.xl`, `typography.fontWeight.bold`, `colors.text`
- Unit: `typography.fontSize.sm`, `colors.textLight`, inline after value

### Weight Distribution Bar

A horizontal visual bar below the metric grid:

- Full width, height 12px, `radii.full`, Background `colors.neutral[100]`
- Left segment: `colors.primary[300]` — proportion = `topSashWeight / totalWeight`
- Right segment: `colors.primary[500]` — proportion = `bottomSashWeight / totalWeight`
- Labels below: "Top" (left-aligned) and "Bottom" (right-aligned), `typography.fontSize.xs`, `colors.textSecondary`
- Spacing: Top margin `spacing.md` (16px)

## 7. Tab: Cost

Driven by the `usePricing` hook. Renders different states conditionally:

### Loading State

- Component: `LoadingState` (variant: `skeleton-card`)
- Shows 3 skeleton cards stacked vertically

### Error State

- Component: `ErrorState`
- Message: "Could not load pricing data"
- `onRetry`: re-trigger `usePricing` fetch
- Button: `Button` (variant: `secondary`, label: "Retry")

### Empty State

- Component: `EmptyState`
- Icon: `pricetag-outline`
- Title: "Pricing unavailable"
- Description: "No matched products for your timber selection"
- No action button

### Success State

- **CostBreakdown component** (Wave 5 implementation — placeholder card for now)
  - Card (variant: `elevated`) with label "Estimated Material Cost"
  - Total value: `typography.fontSize.2xl`, `typography.fontWeight.bold`, `colors.primary[600]`
- **PriceBadge** (variant: based on data freshness — `verified` | `estimated` | `stale`)
  - Displays supplier name + last verified date
  - Positioned below the cost card, right-aligned

## 8. Navigation

| Action       | Trigger               | Destination                                       |
|--------------|-----------------------|---------------------------------------------------|
| Edit         | Top bar "Edit" button | Editor screen, inputs restored from route params  |
| Tab switch   | TabBar `onTabChange`  | In-screen state, no navigation                    |

### Route Params (Result → Editor)

When navigating back to Editor, pass the original inputs as route params to preserve state:

```typescript
navigation.navigate('Editor', {
  templateId: result.templateId,
  inputs: result.inputs,
});
```

## 9. States Summary

| Tab      | Loading       | Error         | Empty         | Success       |
|----------|---------------|---------------|---------------|---------------|
| Cut List | —             | —             | `EmptyState`  | FlatList      |
| Glass    | —             | —             | Hidden tab    | Card          |
| Weights  | —             | —             | Hidden tab    | Grid + Bar    |
| Cost     | `LoadingState`| `ErrorState`  | `EmptyState`  | `CostBreakdown` + `PriceBadge` |

## 10. Design Tokens Integration

| Element              | Token                                                             |
|----------------------|-------------------------------------------------------------------|
| Screen background    | `colors.neutral[50]`                                              |
| Surface (cards, bars)| `colors.surface`                                                  |
| Active tab indicator | `colors.primary[500]`                                             |
| Section padding      | `spacing.md` (16px)                                               |
| Item spacing         | `spacing.sm` (8px)                                                |
| Tab label size       | `typography.fontSize.md`                                          |
| Content text size    | `typography.fontSize.md`                                          |
| Metric values        | `typography.fontSize.xl` or `typography.fontSize.lg`              |
| Border/dividers      | `colors.border`, `colors.neutral[200]`                            |
