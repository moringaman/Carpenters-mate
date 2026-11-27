import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import type { CutPart } from '@carpenters-mate/shared-types';
import { solidMaterialForSpecies, materialLabel, CostLine } from '@carpenters-mate/pricing-engine';
import { usePricing } from '../hooks/usePricing';
import { formatPrice } from '../utils/timberCalculator';
import { colors, shadows } from '../theme';

interface TimberPriceCardProps {
  cutList: CutPart[];
  /** The template's species select (pine, oak, sapele, accoya). */
  woodSpecies: string;
}

const SHEET_MATERIALS = ['mdf', 'plywood'];
const SOLID_MATERIALS = ['redwood', 'whitewood', 'oak', 'sapele', 'accoya'];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function sourceLabel(line: CostLine): string {
  if (!line.source) return '';
  const who = line.source === 'savoy' ? 'Savoy Timber' : line.source === 'stub' ? 'sample price' : line.source;
  return line.fetchedAt ? `${who}, ${formatDate(line.fetchedAt)}` : who;
}

function Selector({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <>
      <Text style={styles.sectionTitle}>{label}</Text>
      <View style={styles.categorySelector}>
        {options.map((id) => (
          <TouchableOpacity
            key={id}
            style={[styles.categoryButton, value === id && styles.categoryButtonActive]}
            onPress={() => onChange(id)}
          >
            <Text style={[styles.categoryText, value === id && styles.categoryTextActive]}>
              {materialLabel(id).replace(/ \(.*\)$/, '')}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
}

function LineCard({ line }: { line: CostLine }) {
  return (
    <View style={styles.requirementItem}>
      <View style={styles.reqHeader}>
        <Text style={styles.thickness}>
          {line.material} · {line.section}
        </Text>
        <View style={styles.reqHeaderRight}>
          <Text style={styles.reqPrice}>{line.total === null ? 'Not priced' : formatPrice(line.total)}</Text>
        </View>
      </View>
      <View style={styles.partsList}>
        {line.parts.map((part, i) => (
          <View key={`${part.name}-${i}`} style={styles.partRow}>
            <Text style={styles.partItem}>
              {part.qty}x {part.name}
            </Text>
            <Text style={styles.partCost}>
              {line.group === 'hardware' ? '' : `${part.length} x ${part.width} x ${part.thickness}`}
            </Text>
          </View>
        ))}
      </View>
      {line.stock.length > 0 && (
        <View style={styles.sheetsInfo}>
          {line.stock.map((st) => (
            <Text key={st.size} style={styles.sheetsText}>
              Buy {st.count} x {st.size} @ {formatPrice(st.unitPrice)} = {formatPrice(st.count * st.unitPrice)}
            </Text>
          ))}
          {line.source ? (
            <Text
              style={styles.matchedLabel}
              onPress={line.sourceUrl ? () => Linking.openURL(line.sourceUrl!) : undefined}
            >
              {sourceLabel(line)}
            </Text>
          ) : null}
        </View>
      )}
      {line.note ? <Text style={styles.note}>{line.note}</Text> : null}
    </View>
  );
}

export default function TimberPriceCard({ cutList, woodSpecies }: TimberPriceCardProps) {
  const [sheetMaterial, setSheetMaterial] = useState('mdf');
  const [solidMaterial, setSolidMaterial] = useState(solidMaterialForSpecies(woodSpecies));
  const { estimate, isLoading, error, reload } = usePricing(cutList, sheetMaterial, solidMaterial);

  const hasSheet = cutList.some((p) => p.category === 'sheet');
  const hasSolid = cutList.some((p) => p.category === 'solid');
  const groups: { title: string; group: CostLine['group'] }[] = [
    { title: 'SOLID TIMBER', group: 'solid' },
    { title: 'SHEET MATERIALS', group: 'sheet' },
    { title: 'GLASS', group: 'glass' },
    { title: 'HARDWARE', group: 'hardware' },
  ];

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Timber Cost Estimate</Text>

      {hasSolid && <Selector label="SOLID TIMBER" options={SOLID_MATERIALS} value={solidMaterial} onChange={setSolidMaterial} />}
      {hasSheet && <Selector label="SHEET MATERIAL" options={SHEET_MATERIALS} value={sheetMaterial} onChange={setSheetMaterial} />}

      <View style={styles.summaryBox}>
        {error ? (
          <Text style={styles.note} onPress={reload}>
            Couldn't load prices ({error}). Tap to retry.
          </Text>
        ) : (
          <>
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>Estimated Cost</Text>
              <Text style={styles.priceValue}>{estimate ? formatPrice(estimate.total) : '–'}</Text>
            </View>
            {estimate && (
              <Text style={styles.note}>
                {estimate.pricesFetchedAt
                  ? `Prices from Savoy Timber, fetched ${formatDate(estimate.pricesFetchedAt)}, inc. VAT, before delivery.`
                  : 'No supplier prices loaded yet. Run `pnpm prices:refresh`.'}
                {estimate.usesSamplePrices ? ' Includes sample prices, not real ones.' : ''}
                {estimate.unpriced ? ` ${estimate.unpriced} line(s) not fully priced: see notes below.` : ''}
              </Text>
            )}
          </>
        )}
      </View>

      <View style={styles.requirementsList}>
        {estimate &&
          groups.map(({ title, group }) => {
            const lines = estimate.lines.filter((l) => l.group === group);
            if (lines.length === 0) return null;
            return (
              <View key={group}>
                <Text style={styles.sectionTitle}>{title}</Text>
                {lines.map((line, i) => (
                  <LineCard key={`${group}-${line.section}-${i}`} line={line} />
                ))}
              </View>
            );
          })}
      </View>

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    ...shadows.card,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginBottom: 16,
  },
  categorySelector: {
    flexDirection: 'row',
    marginBottom: 16,
    gap: 8,
  },
  categoryButton: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: colors.background,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryButtonActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  categoryTextActive: {
    color: colors.text,
  },
  summaryBox: {
    backgroundColor: colors.backgroundWarm,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  priceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  priceValue: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.accent,
  },
  note: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 8,
    fontStyle: 'italic',
  },
  requirementsList: {
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textLight,
    letterSpacing: 1,
    marginBottom: 12,
  },
  requirementItem: {
    backgroundColor: colors.background,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  thickness: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  reqArea: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  reqHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  reqPrice: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.accent,
  },
  partsList: {
    marginBottom: 8,
  },
  partRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  partItem: {
    fontSize: 12,
    color: colors.textSecondary,
    flex: 1,
  },
  partCost: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
  sheetsInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 4,
  },
  sheetsText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  moreParts: {
    fontSize: 12,
    color: colors.accent,
    marginTop: 4,
    fontWeight: '600',
  },
  matchedProduct: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 4,
  },
  matchedLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    flex: 1,
  },
  matchedPrice: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.accent,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(255,255,255,0.7)',
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
