import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useTheme } from '../../theme';

interface SectionHeaderProps {
  title: string;
  action?: { label: string; onPress: () => void };
  count?: number;
}

export function SectionHeader({ title, action, count }: SectionHeaderProps) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
        <Text style={{ fontSize: theme.typography.fontSize.lg, fontWeight: theme.typography.fontWeight.semibold, color: theme.colors.neutral[900] }}>{title}</Text>
        {count !== undefined && <View style={{ backgroundColor: theme.colors.neutral[200], borderRadius: theme.radii.full, paddingHorizontal: 6, paddingVertical: 2 }}><Text style={{ fontSize: theme.typography.fontSize.xs, color: theme.colors.neutral[600] }}>{count}</Text></View>}
      </View>
      {action && <TouchableOpacity onPress={action.onPress}><Text style={{ fontSize: theme.typography.fontSize.sm, color: theme.colors.primary[500] }}>{action.label}</Text></TouchableOpacity>}
    </View>
  );
}
