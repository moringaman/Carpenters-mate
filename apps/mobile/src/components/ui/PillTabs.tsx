import React from 'react';
import { View, Text, TouchableOpacity, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';

interface PillTabsProps<T extends string> {
  tabs: readonly { id: T; label: string; badge?: string | number }[];
  value: T;
  onChange: (id: T) => void;
  /** stretch = tabs share the width equally; otherwise they hug their labels */
  stretch?: boolean;
  size?: 'sm' | 'md';
  style?: StyleProp<ViewStyle>;
}

/** Pill-shaped tab chips on a translucent track: the selected one is solid white. */
export function PillTabs<T extends string>({ tabs, value, onChange, stretch, size = 'md', style }: PillTabsProps<T>) {
  const { colors, radii, typography, shadows } = useTheme();
  const padV = size === 'sm' ? 8 : 11;
  return (
    <View style={[{
      flexDirection: 'row', alignSelf: stretch ? 'stretch' : 'flex-start', gap: 4, padding: 4,
      backgroundColor: colors.glassMuted, borderRadius: radii.full, borderWidth: 1, borderColor: colors.glassBorder,
    }, style]}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <TouchableOpacity
            key={t.id}
            onPress={() => onChange(t.id)}
            activeOpacity={0.8}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={{
              flex: stretch ? 1 : undefined, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
              paddingVertical: padV, paddingHorizontal: 18, borderRadius: radii.full,
              backgroundColor: active ? colors.surface : 'transparent',
              ...(active ? shadows.sm : shadows.none),
            }}
          >
            <Text style={{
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
