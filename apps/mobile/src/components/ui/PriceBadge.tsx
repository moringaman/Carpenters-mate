import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../theme';

const VERIFIED_HOURS = 25;
const STALE_DAYS = 7;

interface PriceBadgeProps {
  price?: number;
  supplier?: string;
  lastVerified?: Date;
  variant?: 'verified' | 'estimated' | 'stale' | 'unavailable';
}

export function PriceBadge({ price, supplier, lastVerified, variant }: PriceBadgeProps) {
  const theme = useTheme();
  const computedVariant = variant || (() => {
    if (!lastVerified) return 'unavailable';
    const hours = (Date.now() - lastVerified.getTime()) / 3600000;
    if (hours <= VERIFIED_HOURS) return 'verified';
    if (hours <= STALE_DAYS * 24) return 'estimated';
    return 'stale';
  })();
  const colors = {
    verified: theme.colors.success.DEFAULT, estimated: theme.colors.warning.DEFAULT,
    stale: theme.colors.error.DEFAULT, unavailable: theme.colors.neutral[400],
  };
  const labels = { verified: 'Verified', estimated: 'Estimated', stale: 'Stale', unavailable: 'Unavailable' };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors[computedVariant] }} />
      <Text style={{ fontSize: theme.typography.fontSize.xs, color: colors[computedVariant] }}>
        {labels[computedVariant]}{supplier ? ` · ${supplier}` : ''}{price !== undefined ? ` · £${price.toFixed(2)}` : ''}
      </Text>
    </View>
  );
}
