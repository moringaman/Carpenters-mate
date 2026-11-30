import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Share, LayoutChangeEvent } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import type { CutPart } from '@carpenters-mate/shared-types';
import { buildShoppingList, estimateCost, shoppingListText, BoardPlan, SheetCutPlan, ShoppingLine } from '@carpenters-mate/pricing-engine';
import { usePricing } from '../hooks/usePricing';
import { formatPrice } from '../utils/timberCalculator';
import { colors, shadows } from '../theme';
import { Materials, Selector, SHEET_MATERIALS, SOLID_MATERIALS } from './TimberPriceCard';

interface ShoppingListCardProps {
  cutList: CutPart[];
  /** Design name for the shared list, e.g. "Box Sash Window". */
  title: string;
  materials: Materials;
  /** Inside another panel (the 3D view): no card background of its own. */
  embedded?: boolean;
}

const GROUP_TITLES: Record<ShoppingLine['group'], string> = {
  solid: 'TIMBER',
  sheet: 'SHEET MATERIALS',
  glass: 'GLASS',
  hardware: 'HARDWARE & FIXINGS',
};

/** Alternating fills so neighbouring cuts read as separate pieces. */
const CUT_FILLS = [colors.peach[200], colors.amber[500], colors.primary[400], colors.peach[300]];

function useWidth(): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(0);
  return [w, (e) => setW(e.nativeEvent.layout.width)];
}

/** One stock length drawn to scale with its cuts, offcut hatched pale. */
function BoardBar({ board, index, scaleMm }: { board: BoardPlan; index: number; scaleMm: number }) {
  const [w, onLayout] = useWidth();
  const H = 30;
  const k = w / scaleMm;
  let x = 0;
  return (
    <View style={styles.planRow}>
      <Text style={styles.planLabel}>
        Board {index + 1} · {(board.lengthMm / 1000).toFixed(1)} m · offcut {board.offcutMm} mm
      </Text>
      <View onLayout={onLayout} style={{ height: H }}>
        {w > 0 && (
          <Svg width={w} height={H}>
            <Rect x={0} y={0} width={board.lengthMm * k} height={H} rx={4} fill={colors.peach[50]} stroke={colors.border} />
            {board.cuts.map((c, i) => {
              const cx = x;
              x += c.length + 3;
              const cw = c.length * k;
              return (
                <React.Fragment key={i}>
                  <Rect x={cx * k} y={2} width={Math.max(cw, 1)} height={H - 4} rx={3} fill={CUT_FILLS[i % CUT_FILLS.length]} />
                  {cw > 46 && (
                    <SvgText x={cx * k + cw / 2} y={H / 2 + 4} fontSize={11} fontWeight="600" fill={colors.text} textAnchor="middle">
                      {String(c.length)}
                    </SvgText>
                  )}
                </React.Fragment>
              );
            })}
          </Svg>
        )}
      </View>
      <Text style={styles.planCuts}>{board.cuts.map((c) => `${c.name} ${c.length}`).join(' · ')}</Text>
    </View>
  );
}

/** A sheet drawn to scale with each part where it's cut. */
function SheetDiagram({ sheet, index }: { sheet: SheetCutPlan; index: number }) {
  const [w, onLayout] = useWidth();
  const k = w / sheet.lengthMm;
  const h = sheet.widthMm * k;
  return (
    <View style={styles.planRow}>
      <Text style={styles.planLabel}>
        Sheet {index + 1} · {sheet.lengthMm} x {sheet.widthMm} mm
      </Text>
      <View onLayout={onLayout} style={{ height: h || 1, maxWidth: 640 }}>
        {w > 0 && (
          <Svg width={w} height={h}>
            <Rect x={0} y={0} width={w} height={h} rx={4} fill={colors.peach[50]} stroke={colors.border} />
            {sheet.cuts.map((c, i) => {
              // offsets are from the trimmed corner; the 5 mm edge trim is too small to draw
              const rx = c.x * k, ry = c.y * k, rw = c.length * k, rh = c.width * k;
              return (
                <React.Fragment key={i}>
                  <Rect x={rx} y={ry} width={rw} height={rh} fill={CUT_FILLS[i % CUT_FILLS.length]} stroke={colors.surface} strokeWidth={1} />
                  {rw > 60 && rh > 26 && (
                    <>
                      <SvgText x={rx + rw / 2} y={ry + rh / 2 - 2} fontSize={11} fontWeight="600" fill={colors.text} textAnchor="middle">
                        {c.name.length > rw / 7 ? `${c.name.slice(0, Math.max(3, Math.floor(rw / 7) - 1))}…` : c.name}
                      </SvgText>
                      <SvgText x={rx + rw / 2} y={ry + rh / 2 + 11} fontSize={10} fill={colors.textSecondary} textAnchor="middle">
                        {`${c.length} x ${c.width}`}
                      </SvgText>
                    </>
                  )}
                </React.Fragment>
              );
            })}
          </Svg>
        )}
      </View>
    </View>
  );
}

function LineCard({ line, ticked, onTick }: { line: ShoppingLine; ticked: Set<string>; onTick: (key: string) => void }) {
  const [showPlan, setShowPlan] = useState(false);
  const hasPlan = !!(line.boards?.length || line.sheets?.length);
  const longest = Math.max(...(line.boards ?? []).map((b) => b.lengthMm), 1);
  return (
    <View style={styles.lineCard}>
      <Text style={styles.lineHeading}>{line.heading}</Text>
      {line.items.map((item, i) => {
        const key = `${line.heading}|${i}`;
        const done = ticked.has(key);
        const what = line.group === 'solid' || line.group === 'sheet'
          ? `${item.size} ${item.qty === 1 ? item.unit : `${item.unit}s`}`
          : `${item.description}${item.size ? ` · ${item.size}` : ''}`;
        return (
          <TouchableOpacity key={key} style={styles.itemRow} onPress={() => onTick(key)} accessibilityRole="checkbox" accessibilityState={{ checked: done }}>
            <View style={[styles.checkbox, done && styles.checkboxOn]}>{done && <Text style={styles.tick}>✓</Text>}</View>
            <Text style={[styles.qty, done && styles.doneText]}>{item.qty} ×</Text>
            <Text style={[styles.itemText, done && styles.doneText]}>{what}</Text>
            <Text style={styles.itemPrice}>{item.total === null ? '' : formatPrice(item.total)}</Text>
          </TouchableOpacity>
        );
      })}
      {line.note ? <Text style={styles.note}>{line.note}</Text> : null}
      {hasPlan && (
        <>
          <TouchableOpacity onPress={() => setShowPlan((v) => !v)} style={styles.planToggle}>
            <Text style={styles.planToggleText}>{showPlan ? 'Hide cutting plan ▴' : 'Show cutting plan ▾'}</Text>
          </TouchableOpacity>
          {showPlan && (
            <View style={styles.plan}>
              {line.boards?.map((b, i) => <BoardBar key={i} board={b} index={i} scaleMm={longest} />)}
              {line.sheets?.map((s, i) => <SheetDiagram key={i} sheet={s} index={i} />)}
            </View>
          )}
        </>
      )}
    </View>
  );
}

/**
 * What to buy to make the design yourself: stock lengths by section, sheets
 * by size, glass panes and hardware, each with a cutting plan, and a share
 * button that sends the list as text (checkboxes and all).
 */
export default function ShoppingListCard({ cutList, title, materials, embedded }: ShoppingListCardProps) {
  const { estimate, isLoading, error, offlineSince, reload } = usePricing(cutList, materials.sheet, materials.solid);
  // Without prices (API down) still plan the cuts on common stock sizes.
  const list = useMemo(() => {
    if (estimate) return buildShoppingList(estimate);
    if (error) return buildShoppingList(estimateCost(cutList, [], { sheetMaterial: materials.sheet, solidMaterial: materials.solid }));
    return null;
  }, [estimate, error, cutList, materials.sheet, materials.solid]);
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const toggle = (key: string) =>
    setTicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const hasSheet = cutList.some((p) => p.category === 'sheet');
  const hasSolid = cutList.some((p) => p.category === 'solid');
  const itemCount = list?.lines.reduce((s, l) => s + l.items.length, 0) ?? 0;

  const share = () => {
    if (!list) return;
    Share.share({ title: `Shopping list: ${title}`, message: shoppingListText(list, title) }).catch(() => undefined);
  };

  return (
    <View style={embedded ? styles.embedded : styles.container}>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Shopping List</Text>
        <TouchableOpacity style={[styles.shareButton, !list && { opacity: 0.5 }]} onPress={share} disabled={!list}>
          <Text style={styles.shareText}>Share list ↗</Text>
        </TouchableOpacity>
      </View>
      <Text style={styles.intro}>
        Raw stock to buy if you're cutting the parts yourself. Lengths allow 3 mm per saw cut and 25 mm trim per board.
      </Text>

      {hasSolid && <Selector label="SOLID TIMBER" options={SOLID_MATERIALS} value={materials.solid} onChange={materials.setSolid} />}
      {hasSheet && <Selector label="SHEET MATERIAL" options={SHEET_MATERIALS} value={materials.sheet} onChange={materials.setSheet} />}

      {error ? (
        <Text style={[styles.note, { marginBottom: 12 }]} onPress={reload}>
          {offlineSince
            ? `Offline: using prices saved ${new Date(offlineSince).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}. Tap to retry.`
            : `Couldn't load prices (${error}), so timber quantities use common stock sizes and glass uses built-in estimates. Tap to retry.`}
        </Text>
      ) : null}
      {list ? (
        <View style={styles.summaryBox}>
          <Text style={styles.summaryText}>
            {ticked.size} of {itemCount} bought
          </Text>
          <Text style={styles.summaryTotal}>{list.total > 0 ? formatPrice(list.total) : ''}</Text>
          {list.unpriced > 0 && <Text style={styles.note}>{list.unpriced} item(s) not priced (hardware, or no price for that material).</Text>}
        </View>
      ) : null}

      {list &&
        (['solid', 'sheet', 'glass', 'hardware'] as const).map((group) => {
          const lines = list.lines.filter((l) => l.group === group);
          if (!lines.length) return null;
          return (
            <View key={group}>
              <Text style={styles.sectionTitle}>{GROUP_TITLES[group]}</Text>
              {lines.map((line, i) => (
                <LineCard key={`${line.heading}-${i}`} line={line} ticked={ticked} onTick={toggle} />
              ))}
            </View>
          );
        })}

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
  embedded: { marginBottom: 20 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 12 },
  title: { fontSize: 24, fontWeight: '800', fontStyle: 'italic', color: colors.text, letterSpacing: -0.3 },
  shareButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: colors.primary[500],
    ...shadows.button,
  },
  shareText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  intro: { fontSize: 13, color: colors.textSecondary, marginBottom: 18, lineHeight: 18 },
  summaryBox: {
    backgroundColor: colors.peach[50],
    borderRadius: 20,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: colors.peach[200],
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryText: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
  summaryTotal: { fontSize: 28, fontWeight: '300', color: colors.text, fontVariant: ['tabular-nums'] },
  sectionTitle: { fontSize: 12, fontWeight: '700', color: colors.textSecondary, letterSpacing: 1.4, marginBottom: 10, marginTop: 4 },
  lineCard: {
    backgroundColor: colors.glassStrong,
    borderRadius: 20,
    padding: 16,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  lineHeading: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 6 },
  itemRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 10 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxOn: { backgroundColor: colors.primary[500], borderColor: colors.primary[500] },
  tick: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', lineHeight: 15 },
  qty: { fontSize: 15, fontWeight: '700', color: colors.primary[700], minWidth: 34, fontVariant: ['tabular-nums'] },
  itemText: { fontSize: 15, color: colors.text, flex: 1 },
  doneText: { textDecorationLine: 'line-through', color: colors.textSecondary },
  itemPrice: { fontSize: 14, fontWeight: '600', color: colors.text, fontVariant: ['tabular-nums'] },
  note: { fontSize: 12, color: colors.textSecondary, marginTop: 6, lineHeight: 17, flexBasis: '100%' },
  planToggle: { marginTop: 8, paddingVertical: 6 },
  planToggleText: { fontSize: 13, fontWeight: '700', color: colors.primary[600] },
  plan: { paddingTop: 6, gap: 14 },
  planRow: { gap: 6 },
  planLabel: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  planCuts: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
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
