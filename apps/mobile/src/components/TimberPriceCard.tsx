import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Linking } from 'react-native';
import type { CutPart } from '@carpenters-mate/shared-types';
import { solidMaterialForSpecies, materialLabel, CostLine } from '@carpenters-mate/pricing-engine';
import { usePricing } from '../hooks/usePricing';
import { formatPrice } from '../utils/timberCalculator';
import { colors, shadows } from '../theme';
import { HatchedProgress } from './ui';

interface TimberPriceCardProps {
  cutList: CutPart[];
  /** The template's species select (pine, oak, sapele, accoya). */
  woodSpecies: string;
  /** Pass these to share the material choice with other tabs (e.g. the shopping list). */
  materials?: Materials;
  /** Inside another panel (the 3D view): no card background or title of its own. */
  embedded?: boolean;
}

export interface Materials {
  sheet: string;
  solid: string;
  setSheet: (m: string) => void;
  setSolid: (m: string) => void;
}

export const SHEET_MATERIALS = ['mdf', 'plywood'];
export const SOLID_MATERIALS = ['redwood', 'whitewood', 'oak', 'sapele', 'accoya'];

function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function sourceLabel(line: CostLine): string {
  if (!line.source) return '';
  const who = line.source === 'savoy' ? 'Savoy Timber' : line.source === 'stub' ? 'sample price' : line.source === 'estimate' ? 'Estimate' : line.source;
  return line.fetchedAt ? `${who}, ${formatDate(line.fetchedAt)}` : who;
}

export function Selector({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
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
          {line.stock.map((st, i) => (
            <Text key={`${st.size}-${i}`} style={styles.sheetsText}>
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
      {line.estimate ? <Text style={styles.estimate}>{line.estimate}</Text> : null}
      {line.note ? <Text style={styles.note}>{line.note}</Text> : null}
    </View>
  );
}

/** "Oak and glass" from the lines priced by estimate. */
function estimatedWhat(lines: CostLine[]): string {
  const what = [...new Set(lines.filter((l) => l.estimate && l.total !== null).map((l) => (l.group === 'glass' ? 'glass' : l.material)))];
  return what.length > 1 ? `${what.slice(0, -1).join(', ')} and ${what[what.length - 1]}` : what[0] ?? '';
}

/** Sheet / solid material choice, local unless the caller passes shared state. */
export function useMaterials(woodSpecies: string): Materials {
  const [sheet, setSheet] = useState('mdf');
  const [solid, setSolid] = useState(solidMaterialForSpecies(woodSpecies));
  return { sheet, solid, setSheet, setSolid };
}

export default function TimberPriceCard({ cutList, woodSpecies, materials, embedded }: TimberPriceCardProps) {
  const local = useMaterials(woodSpecies);
  const { sheet: sheetMaterial, solid: solidMaterial, setSheet: setSheetMaterial, setSolid: setSolidMaterial } = materials ?? local;
  const { estimate, isLoading, error, offlineSince, reload } = usePricing(cutList, sheetMaterial, solidMaterial);

  const hasSheet = cutList.some((p) => p.category === 'sheet');
  const hasSolid = cutList.some((p) => p.category === 'solid');
  const groups: { title: string; group: CostLine['group'] }[] = [
    { title: 'SOLID TIMBER', group: 'solid' },
    { title: 'SHEET MATERIALS', group: 'sheet' },
    { title: 'GLASS', group: 'glass' },
    { title: 'HARDWARE', group: 'hardware' },
  ];

  return (
    <View style={embedded ? styles.embedded : styles.container}>
      {!embedded && <Text style={styles.title}>Timber Cost Estimate</Text>}

      {hasSolid && <Selector label="SOLID TIMBER" options={SOLID_MATERIALS} value={solidMaterial} onChange={setSolidMaterial} />}
      {hasSheet && <Selector label="SHEET MATERIAL" options={SHEET_MATERIALS} value={sheetMaterial} onChange={setSheetMaterial} />}

      <View style={styles.summaryBox}>
        {error ? (
          <Text style={[styles.note, { marginTop: 0, marginBottom: 10 }]} onPress={reload}>
            {offlineSince
              ? `Offline: using prices saved ${formatDate(offlineSince)}. Tap to retry.`
              : `Couldn't load prices (${error}). Glass uses built-in estimates; timber isn't priced. Tap to retry.`}
          </Text>
        ) : null}
        <>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Estimated cost</Text>
            <Text style={styles.priceValue}>{estimate ? formatPrice(estimate.total) : '–'}</Text>
          </View>
          {estimate && estimate.total > 0 && (() => {
            const split = groups
              .map(({ title, group }, i) => ({
                title,
                value: estimate.lines.filter((l) => l.group === group).reduce((a, l) => a + (l.total ?? 0), 0),
                color: [colors.primary[400], colors.amber[500], colors.peach[200], colors.neutral[200]][i],
                hatch: [colors.primary[500], colors.amber[700], colors.peach[300], colors.neutral[300]][i],
              }))
              .filter((g) => g.value > 0);
            return (
              <>
                <HatchedProgress segments={split} height={14} style={{ marginTop: 14 }} />
                <View style={styles.legend}>
                  {split.map((g) => (
                    <View key={g.title} style={styles.legendItem}>
                      <View style={[styles.legendDot, { backgroundColor: g.color }]} />
                      <Text style={styles.legendText}>
                        {g.title.charAt(0) + g.title.slice(1).toLowerCase()} {Math.round((g.value / estimate.total) * 100)}%
                      </Text>
                    </View>
                  ))}
                </View>
              </>
            );
          })()}
          {estimate && (
            <Text style={styles.note}>
              {[
                estimate.pricesFetchedAt
                  ? `Prices from Savoy Timber, fetched ${formatDate(estimate.pricesFetchedAt)}, inc. VAT, before delivery.`
                  : error ? '' : 'No supplier prices loaded yet. Run `pnpm prices:refresh`.',
                estimate.usesSamplePrices ? 'Includes sample prices, not real ones.' : '',
                estimate.usesEstimates ? `${estimatedWhat(estimate.lines).replace(/^./, (c) => c.toUpperCase())} prices are estimates, not supplier quotes.` : '',
                estimate.unpriced ? `${estimate.unpriced} line(s) not fully priced: see notes below.` : '',
              ].filter(Boolean).join(' ')}
            </Text>
          )}
        </>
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
    backgroundColor: colors.glass,
    borderRadius: 28,
    padding: 24,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: colors.glassBorder,
    ...shadows.card,
  },
  embedded: {
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    fontStyle: 'italic',
    color: colors.text,
    marginBottom: 18,
    letterSpacing: -0.3,
  },
  categorySelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 18,
    gap: 8,
  },
  categoryButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: colors.surface,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.inputBorder,
  },
  categoryButtonActive: {
    backgroundColor: colors.primary[500],
    borderColor: colors.primary[500],
    ...shadows.button,
  },
  categoryText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },
  categoryTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  summaryBox: {
    backgroundColor: colors.peach[50],
    borderRadius: 20,
    padding: 20,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.peach[200],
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
    alignItems: 'flex-end',
  },
  priceLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
    marginBottom: 8,
  },
  priceValue: {
    fontSize: 48,
    lineHeight: 54,
    fontWeight: '300',
    color: colors.text,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginTop: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  note: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 10,
    lineHeight: 17,
  },
  estimate: {
    fontSize: 12,
    fontStyle: 'italic',
    color: colors.amber[700],
    marginTop: 8,
    lineHeight: 17,
  },
  requirementsList: {
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    letterSpacing: 1.4,
    marginBottom: 10,
    marginTop: 4,
  },
  requirementItem: {
    backgroundColor: colors.glassStrong,
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  reqHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  thickness: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
    flexShrink: 1,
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
    fontSize: 20,
    fontWeight: '300',
    color: colors.primary[600],
    fontVariant: ['tabular-nums'],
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
    fontSize: 13,
    color: colors.textSecondary,
    flex: 1,
  },
  partCost: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  sheetsInfo: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 4,
    gap: 4,
  },
  sheetsText: {
    fontSize: 13,
    color: colors.text,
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
    fontSize: 12,
    color: colors.primary[700],
    fontWeight: '600',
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
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
