import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle } from 'react-native';
import { useTheme } from '../../theme';

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  children: React.ReactNode;
  style?: ViewStyle;
}

export function Button({ variant = 'primary', size = 'md', disabled, loading, onPress, children, style }: ButtonProps) {
  const theme = useTheme();
  const heights = { sm: theme.components.buttonHeight.sm, md: theme.components.buttonHeight.md, lg: theme.components.buttonHeight.lg };
  const bgColors = {
    primary: theme.colors.primary[500], secondary: 'transparent',
    danger: theme.colors.error.DEFAULT, ghost: 'transparent',
  };
  const textColors = {
    primary: theme.colors.neutral[0], secondary: theme.colors.primary[500],
    danger: theme.colors.neutral[0], ghost: theme.colors.primary[500],
  };
  const borderColors = {
    primary: 'transparent', secondary: theme.colors.primary[500],
    danger: 'transparent', ghost: 'transparent',
  };
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      style={[{
        height: heights[size], backgroundColor: bgColors[variant],
        borderWidth: variant === 'secondary' ? 1 : 0, borderColor: borderColors[variant],
        borderRadius: theme.radii.md, paddingHorizontal: theme.spacing.md,
        alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : 1,
      }, style]}
    >
      {loading ? <ActivityIndicator color={textColors[variant]} /> : <Text style={{ color: textColors[variant], fontSize: theme.typography.fontSize.md, fontWeight: theme.typography.fontWeight.semibold }}>{children}</Text>}
    </TouchableOpacity>
  );
}
