import React, { useState } from 'react';
import { View, Text, TouchableOpacity, ViewStyle, StyleProp, LayoutChangeEvent } from 'react-native';
import { useTheme } from '../../theme';

interface PillTabsProps<T extends string> {
  tabs: readonly { id: T; label: string; badge?: string | number }[];
  value: T;
  onChange: (id: T) => void;
  /**
   * stretch = tabs grow to fill the row; otherwise they hug their labels. Either way a label
   * never wraps: when the tabs don't fit on one line they wrap onto a second row instead.
   */
  stretch?: boolean;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}

/** Pill-shaped tab chips on a translucent track: the selected one is solid white. */
export function PillTabs<T extends string>({ tabs, value, onChange, stretch, size = 'md', style }: PillTabsProps<T>) {
  const { colors, radii, typography, shadows } = useTheme();
  const padV = size === 'sm' ? 8 : 11;
  // stretched tabs grow to fill the row anyway, so their padding is only a minimum: keeping it
  // tight lets more tabs fit on one row before they wrap
  const padH = (size === 'sm' ? 12 : 18) - (stretch ? 4 : 0);
  // A fully rounded track turns into a lozenge once it holds two rows, so it switches to the
  // card radius when the tabs have wrapped.
  const [rowHeight, setRowHeight] = useState(0);
  const [trackHeight, setTrackHeight] = useState(0);
  const wrapped = rowHeight > 0 && trackHeight > rowHeight * 1.5 + 8;
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setTrackHeight(e.nativeEvent.layout.height)}
      style={[{
        flexDirection: 'row', flexWrap: 'wrap', alignSelf: stretch ? 'stretch' : 'flex-start', gap: 4, padding: 4,
        backgroundColor: colors.glassMuted, borderRadius: wrapped ? radii.xl : radii.full, borderWidth: 1, borderColor: colors.glassBorder,
      }, style]}
    >
      {tabs.map((t, i) => {
        const active = t.id === value;
        return (
          <TouchableOpacity
            key={t.id}
            onPress={() => onChange(t.id)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onLayout={i === 0 ? (e: LayoutChangeEvent) => setRowHeight(e.nativeEvent.layout.height) : undefined}
            style={{
              // grow from the label's own width (not from 0) so a long label is never squeezed
              flexGrow: stretch ? 1 : 0, flexShrink: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
              paddingVertical: padV, paddingHorizontal: padH, borderRadius: radii.full,
              backgroundColor: active ? colors.surface : 'transparent',
              ...(active ? shadows.sm : shadows.none),
            }}
          >
            <Text numberOfLines={1} style={{
              fontSize: size === 'sm' ? typography.fontSize.sm : typography.fontSize.md,
              fontWeight: active ? typography.fontWeight.bold : typography.fontWeight.medium,
              color: active ? colors.text : colors.textSecondary,
            }}>{t.label}</Text>
            {t.badge !== undefined && (
              <View style={{ minWidth: 20, paddingHorizontal: 6, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? colors.primary[500] : colors.peach[200] }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: active ? colors.neutral[0] : colors.primary[700] }}>{t.badge}</Text>
              </View>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
