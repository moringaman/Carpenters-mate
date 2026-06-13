# Component Catalog Specification

This document specifies the core UI components for the Carpenter's Mate mobile app, referencing the design tokens defined in `packages/shared-types/src/design-tokens.ts`.

## 1. Button

**Props:**
```typescript
interface ButtonProps {
  variant: 'primary' | 'secondary' | 'danger' | 'ghost';
  size: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  children: ReactNode;
}
```

**Design Tokens:**
- **Heights:** `componentTokens.buttonHeight` (sm=32, md=44, lg=52)
- **Primary:** Background `colors.primary[500]`, Text `colors.neutral[0]` (white)
- **Secondary:** Border only (no background), Border `colors.primary[500]`, Text `colors.primary[500]`
- **Danger:** Background `colors.error.DEFAULT`, Text `colors.neutral[0]`
- **Ghost:** No border, no background, Text `colors.primary[500]`
- **Disabled:** Opacity 0.5
- **Radii:** `radii.md` (8px)
- **Shadows:** `shadows.button` (for primary and danger variants)

## 2. Card

**Props:**
```typescript
interface CardProps {
  variant?: 'default' | 'elevated' | 'bordered';
  children: ReactNode;
  style?: ViewStyle;
}
```

**Design Tokens:**
- **Default:** Background `colors.neutral[50]`, Shadow `shadows.sm`
- **Elevated:** Background `colors.surface`, Shadow `shadows.md`
- **Bordered:** Background `colors.surface`, Border `colors.neutral[200]`, Border Width 1px, No shadow
- **Padding:** `componentTokens.cardPadding` (16px)
- **Radii:** `radii.lg` (12px)

## 3. InputField

**Props:**
```typescript
interface InputFieldProps {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: KeyboardTypeOptions;
  error?: string;
  helperText?: string;
  disabled?: boolean;
}
```

**Design Tokens:**
- **Height:** `componentTokens.inputHeight.md` (48px)
- **Background:** `colors.surface`
- **Border:** `colors.inputBorder` (default), `colors.primary[500]` (focused), `colors.error.DEFAULT` (error)
- **Border Width:** 1.5px
- **Radii:** `radii.md` (8px)
- **Label Text:** `colors.textSecondary`, `typography.fontSize.sm`, `typography.fontWeight.medium`
- **Input Text:** `colors.text`, `typography.fontSize.md`
- **Helper/Error Text:** `typography.fontSize.xs`, `colors.textLight` (helper), `colors.error.DEFAULT` (error)

## 4. DimensionInput

**Props:**
```typescript
interface DimensionInputProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: 'mm' | 'inches';
  min?: number;
  max?: number;
}
```

**Design Tokens:**
- **Base:** Uses `InputField` styling
- **Input:** Numeric only
- **Unit Toggle:** Button inside or next to input to toggle between 'mm' and 'inches'
- **Conversion:** 1mm = 0.03937in
- **Validation:** Enforces `min` and `max` bounds if provided

## 5. PriceBadge

**Props:**
```typescript
interface PriceBadgeProps {
  price?: number;
  supplier?: string;
  lastVerified?: Date;
  variant: 'verified' | 'estimated' | 'stale' | 'unavailable';
}
```

**Design Tokens:**
- **Verified:** Background `colors.success.light`, Text `colors.success.DEFAULT`
- **Estimated:** Background `colors.warning.light`, Text `colors.warning.DEFAULT`
- **Stale:** Background `colors.error.light`, Text `colors.error.DEFAULT`
- **Unavailable:** Background `colors.neutral[100]`, Text `colors.neutral[400]`
- **Padding:** Horizontal `spacing.sm` (8px), Vertical `spacing.xs` (4px)
- **Radii:** `radii.full` (9999px)
- **Text:** `typography.fontSize.xs`, `typography.fontWeight.semibold`

## 6. SectionHeader

**Props:**
```typescript
interface SectionHeaderProps {
  title: string;
  action?: { label: string; onPress: () => void };
  count?: number;
}
```

**Design Tokens:**
- **Title Text:** `colors.textLight`, `typography.fontSize.sm`, `typography.fontWeight.bold`, uppercase, letter spacing 1px
- **Action Text:** `colors.primary[500]`, `typography.fontSize.sm`, `typography.fontWeight.medium`
- **Count Badge:** Background `colors.neutral[200]`, Text `colors.textSecondary`, `typography.fontSize.xs`, `radii.full`
- **Spacing:** Bottom margin `spacing.md` (16px)

## 7. TabBar

**Props:**
```typescript
interface TabBarProps {
  tabs: { id: string; label: string }[];
  activeTab: string;
  onTabChange: (id: string) => void;
}
```

**Design Tokens:**
- **Container:** Background `colors.surface`, Border Bottom `colors.border`
- **Tab Item:** Padding `spacing.md` (16px)
- **Active Tab:** Border Bottom `colors.primary[500]`, Border Width 2px, Text `colors.primary[500]`, `typography.fontWeight.semibold`
- **Inactive Tab:** Text `colors.textSecondary`, `typography.fontWeight.medium`

## 8. EmptyState

**Props:**
```typescript
interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
}
```

**Design Tokens:**
- **Container:** Padding `spacing.xl` (32px), Align Center, Justify Center
- **Icon:** Size `componentTokens.iconSize.lg` (24px) or larger, Color `colors.neutral[300]`
- **Title Text:** `colors.text`, `typography.fontSize.lg`, `typography.fontWeight.semibold`, Margin Bottom `spacing.sm` (8px)
- **Description Text:** `colors.textSecondary`, `typography.fontSize.md`, Text Align Center, Margin Bottom `spacing.lg` (24px)
- **Action:** Uses `Button` component (primary or secondary variant)

## 9. ErrorState

**Props:**
```typescript
interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}
```

**Design Tokens:**
- **Container:** Background `colors.error.light`, Padding `spacing.md` (16px), Radii `radii.md` (8px), Border `colors.error.DEFAULT`, Border Width 1px
- **Message Text:** `colors.error.dark`, `typography.fontSize.md`, `typography.fontWeight.medium`
- **Retry Action:** Uses `Button` component (danger or secondary variant)

## 10. LoadingState

**Props:**
```typescript
interface LoadingStateProps {
  variant: 'skeleton-card' | 'skeleton-list' | 'spinner-fullscreen';
}
```

**Design Tokens:**
- **Skeleton:** Background `colors.neutral[100]`, animated opacity (pulse)
- **Spinner:** Color `colors.primary[500]`
- **Fullscreen Container:** Background `colors.background` (or semi-transparent overlay), Align Center, Justify Center
