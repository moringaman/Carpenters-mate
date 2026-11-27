import React from 'react';
import { TouchableOpacity, Text, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';

interface IconButtonProps {
  icon: string;
  onPress?: () => void;
  size?: 'sm' | 'md' | 'lg';
  /** active = orange-tinted circle with orange glyph */
  active?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Small round white button holding a single glyph (back, menu, +, −…). */
export function IconButton({ icon, onPress, size = 'md', active, disabled, accessibilityLabel, style }: IconButtonProps) {
  const { colors, shadows, components } = useTheme();
  const d = components.iconButton[size];
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      activeOpacity={0.75}
      style={[{
        width: d, height: d, borderRadius: d / 2, alignItems: 'center', justifyContent: 'center',
        backgroundColor: active ? colors.primary[100] : colors.glassStrong,
        borderWidth: 1, borderColor: active ? colors.primary[200] : colors.glassBorder,
        opacity: disabled ? 0.4 : 1,
        ...shadows.sm,
      }, style]}
    >
      <Text style={{ fontSize: d * 0.42, lineHeight: d * 0.52, color: active ? colors.primary[600] : colors.text, fontWeight: '600' }}>{icon}</Text>
    </TouchableOpacity>
  );
}
