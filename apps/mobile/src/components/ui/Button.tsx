import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';
import { Gradient } from './Gradient';

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Pill button. Primary is an orange → amber gradient; secondary is frosted white. */
export function Button({ variant = 'primary', size = 'md', disabled, loading, onPress, children, style }: ButtonProps) {
  const { colors, gradients, radii, spacing, typography, shadows, components } = useTheme();
  const height = components.buttonHeight[size];
  const textColor = { primary: colors.neutral[0], secondary: colors.text, danger: colors.neutral[0], ghost: colors.primary[600] }[variant];
  const bg = { primary: 'transparent', secondary: colors.glassStrong, danger: colors.error.DEFAULT, ghost: 'transparent' }[variant];
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.85}
      style={[{
        height, backgroundColor: bg, borderRadius: radii.full, paddingHorizontal: spacing.lg,
        borderWidth: variant === 'secondary' ? 1 : 0, borderColor: colors.glassBorder,
        alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
        opacity: disabled ? 0.45 : 1,
        ...(variant === 'primary' && !disabled ? shadows.button : variant === 'secondary' ? shadows.sm : shadows.none),
      }, style]}
    >
      {variant === 'primary' && <Gradient colors={gradients.accent} direction="horizontal" style={[StyleSheet.absoluteFill, { borderRadius: radii.full }]} />}
      {loading ? <ActivityIndicator color={textColor} /> : (
        <Text style={{ color: textColor, fontSize: size === 'sm' ? typography.fontSize.sm : typography.fontSize.md, fontWeight: typography.fontWeight.bold, letterSpacing: 0.3 }}>{children}</Text>
      )}
    </TouchableOpacity>
  );
}
