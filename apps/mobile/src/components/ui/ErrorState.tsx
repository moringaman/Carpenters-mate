import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../theme';
import { Button } from './Button';

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: theme.spacing.xl }}>
      <Text style={{ fontSize: theme.typography.fontSize['2xl'], marginBottom: theme.spacing.md }}>⚠️</Text>
      <Text style={{ fontSize: theme.typography.fontSize.md, color: theme.colors.neutral[700], textAlign: 'center', marginBottom: theme.spacing.lg }}>{message}</Text>
      {onRetry && <Button variant="secondary" onPress={onRetry}>Retry</Button>}
    </View>
  );
}
