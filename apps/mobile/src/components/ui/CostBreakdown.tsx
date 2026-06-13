import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { useTheme } from '../../theme';
import { Card } from './Card';
import { PriceBadge } from './PriceBadge';
import { EmptyState } from './EmptyState';

interface PricedPart { cutPartId: string; cutPartName: string; sku: string; unitPrice: number; quantity: number; totalPrice: number; supplier: string; lastVerified: Date | null; }
interface CostBreakdownProps { pricedParts: PricedPart[] | null; totalCost: number; onRefresh: () => void; }

export function CostBreakdown({ pricedParts, totalCost, onRefresh }: CostBreakdownProps) {
  const theme = useTheme();
  if (!pricedParts || pricedParts.length === 0) return <EmptyState icon="💰" title="Pricing Unavailable" description="Timber prices have not been loaded yet." action={{ label: 'Refresh', onPress: onRefresh }} />;
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: theme.spacing.md }}>
      {pricedParts.map((part, idx) => (
        <Card key={idx} variant={idx === pricedParts.length - 1 ? 'elevated' : 'bordered'} style={{ marginBottom: theme.spacing.sm }}>
          <Text style={{ fontSize: theme.typography.fontSize.md, fontWeight: theme.typography.fontWeight.semibold, color: theme.colors.neutral[900] }}>{part.cutPartName}</Text>
          <Text style={{ fontSize: theme.typography.fontSize.sm, color: theme.colors.neutral[600] }}>SKU: {part.sku} · Qty: {part.quantity} · Unit: £{part.unitPrice.toFixed(2)}</Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.spacing.xs }}>
            <PriceBadge price={part.unitPrice} supplier={part.supplier} lastVerified={part.lastVerified || undefined} />
            <Text style={{ fontSize: theme.typography.fontSize.lg, fontWeight: theme.typography.fontWeight.bold, color: theme.colors.neutral[900] }}>£{part.totalPrice.toFixed(2)}</Text>
          </View>
        </Card>
      ))}
      <View style={{ borderTopWidth: 2, borderTopColor: theme.colors.neutral[900], paddingTop: theme.spacing.md, marginTop: theme.spacing.md, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: theme.typography.fontSize['2xl'], fontWeight: theme.typography.fontWeight.bold, color: theme.colors.neutral[900] }}>Total</Text>
        <Text style={{ fontSize: theme.typography.fontSize['2xl'], fontWeight: theme.typography.fontWeight.bold, color: theme.colors.primary[500] }}>£{totalCost.toFixed(2)}</Text>
      </View>
    </ScrollView>
  );
}
