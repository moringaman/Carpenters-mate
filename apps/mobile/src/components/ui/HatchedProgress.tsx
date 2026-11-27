import React, { useId, useState } from 'react';
import { View, ViewStyle, StyleProp, LayoutChangeEvent } from 'react-native';
import Svg, { Defs, Pattern, Rect, Line, ClipPath } from 'react-native-svg';
import { useTheme } from '../../theme';

interface Segment { value: number; color?: string; hatch?: string }

interface HatchedProgressProps {
  /** One value (0–1) for a progress bar, or several weighted segments for a split bar. */
  value?: number;
  segments?: Segment[];
  height?: number;
  style?: StyleProp<ViewStyle>;
}

/** Rounded bar with diagonal hatching: filled part in orange stripes, remainder in pale peach stripes. */
export function HatchedProgress({ value, segments, height = 14, style }: HatchedProgressProps) {
  const { colors, components } = useTheme();
  const [w, setW] = useState(0);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const segs: Required<Segment>[] = (segments ?? [
    { value: Math.max(0, Math.min(1, value ?? 0)) },
    { value: 1 - Math.max(0, Math.min(1, value ?? 0)), color: colors.peach[100], hatch: colors.peach[200] },
  ]).map((s, i) => ({
    value: s.value,
    color: s.color ?? (i === 0 ? colors.primary[400] : colors.amber[500]),
    hatch: s.hatch ?? (i === 0 ? colors.primary[500] : colors.amber[700]),
  }));
  const total = segs.reduce((a, s) => a + s.value, 0) || 1;
  const { gap, stroke } = components.hatch;
  let x = 0;
  return (
    <View style={[{ height }, style]} onLayout={(e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && (
        <Svg width={w} height={height}>
          <Defs>
            <ClipPath id={`c${uid}`}><Rect x={0} y={0} width={w} height={height} rx={height / 2} /></ClipPath>
            {segs.map((s, i) => (
              <Pattern key={i} id={`p${uid}${i}`} width={gap} height={gap} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <Rect width={gap} height={gap} fill={s.color} />
                <Line x1={0} y1={0} x2={0} y2={gap} stroke={s.hatch} strokeWidth={stroke} />
              </Pattern>
            ))}
          </Defs>
          {segs.map((s, i) => {
            const sw = (s.value / total) * w;
            const r = <Rect key={i} x={x} y={0} width={Math.max(0, sw - (i < segs.length - 1 ? 2 : 0))} height={height} fill={`url(#p${uid}${i})`} clipPath={`url(#c${uid})`} />;
            x += sw;
            return r;
          })}
        </Svg>
      )}
    </View>
  );
}
