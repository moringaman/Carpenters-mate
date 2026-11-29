import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTheme } from '../../theme';

interface SectionHeaderProps {
  title: string;
  action?: { label: string; onPress: () => void };
  count?: number;
}

/** Small grey caps label with an optional peach count chip and an orange action link. */
export function SectionHeader({ title, action, count }: SectionHeaderProps) {
  const { colors, spacing, typography, radii } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: spacing.sm, marginBottom: spacing.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Text style={{ fontSize: typography.fontSize.xs, fontWeight: typography.fontWeight.bold, color: colors.textSecondary, letterSpacing: typography.letterSpacing.caps, textTransform: 'uppercase' }}>{title}</Text>
        {count !== undefined && <View style={{ backgroundColor: colors.peach[200], borderRadius: radii.full, paddingHorizontal: 8, paddingVertical: 2 }}><Text style={{ fontSize: typography.fontSize.xs, fontWeight: '700', color: colors.primary[700] }}>{count}</Text></View>}
      </View>
      {action && <TouchableOpacity onPress={action.onPress}><Text style={{ fontSize: typography.fontSize.sm, fontWeight: '600', color: colors.primary[600] }}>{action.label}</Text></TouchableOpacity>}
    </View>
  );
}
