import React from 'react';
import { View, Text, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';

interface StatProps {
  value: string | number;
  unit?: string;
  label?: string;
  size?: 'md' | 'lg' | 'xl';
  color?: string;
  style?: StyleProp<ViewStyle>;
}

/** Big light-weight number with a small unit beside it ("68 %") and a small grey label. */
export function Stat({ value, unit, label, size = 'lg', color, style }: StatProps) {
  const { colors, typography } = useTheme();
  const fs = { md: typography.fontSize['2xl'], lg: typography.fontSize['4xl'], xl: typography.fontSize.display }[size];
  return (
    <View style={style}>
      {label ? <Text style={{ fontSize: typography.fontSize.sm, color: colors.textSecondary, marginBottom: 2 }}>{label}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        <Text style={{ fontSize: fs, lineHeight: fs * 1.1, fontWeight: typography.fontWeight.light, color: color ?? colors.text, letterSpacing: typography.letterSpacing.tight, fontVariant: ['tabular-nums'] }}>{value}</Text>
        {unit ? <Text style={{ fontSize: Math.max(13, fs * 0.32), fontWeight: typography.fontWeight.medium, color: colors.textSecondary, marginLeft: 4, marginTop: fs * 0.14 }}>{unit}</Text> : null}
      </View>
    </View>
  );
}
