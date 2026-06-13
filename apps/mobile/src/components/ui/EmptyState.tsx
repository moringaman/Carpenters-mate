import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../theme';
import { Button } from './Button';

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl }}>
      {icon && <Text style={{ fontSize: 48, marginBottom: theme.spacing.md }}>{icon}</Text>}
      <Text style={{ fontSize: theme.typography.fontSize.xl, fontWeight: theme.typography.fontWeight.semibold, color: theme.colors.neutral[900], textAlign: 'center', marginBottom: theme.spacing.sm }}>{title}</Text>
      {description && <Text style={{ fontSize: theme.typography.fontSize.md, color: theme.colors.neutral[500], textAlign: 'center', marginBottom: theme.spacing.lg }}>{description}</Text>}
      {action && <Button variant="primary" onPress={action.onPress}>{action.label}</Button>}
    </View>
  );
}
