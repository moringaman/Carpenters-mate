import React from 'react';
import { View, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';

interface CardProps {
  /** default: frosted glass · elevated: brighter glass with a deeper shadow · bordered: flat translucent · muted: faint glass */
  variant?: 'default' | 'elevated' | 'bordered' | 'muted';
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Frosted-glass card: translucent white, bright hairline edge, large radius, soft warm shadow. */
export function Card({ variant = 'default', children, style }: CardProps) {
  const { colors, radii, shadows, components } = useTheme();
  const bg = { default: colors.glass, elevated: colors.glassStrong, bordered: colors.glass, muted: colors.glassMuted }[variant];
  const shadow = variant === 'elevated' ? shadows.md : variant === 'default' ? shadows.card : shadows.none;
  return (
    <View style={[{
      backgroundColor: bg, borderRadius: radii.lg,
      padding: components.cardPadding,
      borderWidth: 1, borderColor: colors.glassBorder,
      ...shadow,
    }, style]}>
      {children}
    </View>
  );
}
