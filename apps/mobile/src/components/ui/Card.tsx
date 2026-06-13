import React from 'react';
import { View, ViewStyle } from 'react-native';
import { useTheme } from '../../theme';

interface CardProps {
  variant?: 'default' | 'elevated' | 'bordered';
  children: React.ReactNode;
  style?: ViewStyle;
}

export function Card({ variant = 'default', children, style }: CardProps) {
  const theme = useTheme();
  const shadowStyle = variant === 'elevated' ? theme.shadows.md : variant === 'default' ? theme.shadows.sm : theme.shadows.none;
  return (
    <View style={[{
      backgroundColor: theme.colors.neutral[50], borderRadius: theme.radii.lg,
      padding: theme.components.cardPadding,
      borderWidth: variant === 'bordered' ? 1 : 0, borderColor: theme.colors.neutral[200],
      ...shadowStyle,
    }, style]}>
      {children}
    </View>
  );
}
