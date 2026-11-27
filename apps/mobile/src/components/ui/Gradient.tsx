import React, { useId, useState } from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Rect } from 'react-native-svg';

interface GradientProps {
  colors: readonly string[];
  /** 'vertical' runs top → bottom, 'horizontal' left → right, 'diagonal' top-left → bottom-right. */
  direction?: 'vertical' | 'horizontal' | 'diagonal';
  /** Optional stop offsets (0–1), one per colour. Evenly spaced when omitted. */
  locations?: readonly number[];
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/** A linear gradient fill drawn with react-native-svg (no native gradient module needed). */
export function Gradient({ colors, direction = 'vertical', locations, style, children }: GradientProps) {
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const end = direction === 'vertical' ? { x2: '0', y2: '1' } : direction === 'horizontal' ? { x2: '1', y2: '0' } : { x2: '1', y2: '1' };
  // Size the SVG from layout: a percentage-sized Svg does not always follow its parent when it resizes.
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View style={[{ overflow: 'hidden' }, style]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w > 0 && <Svg style={StyleSheet.absoluteFill} width={size.w} height={size.h}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" {...end}>
            {colors.map((c, i) => (
              <Stop key={i} offset={locations?.[i] ?? (colors.length === 1 ? 0 : i / (colors.length - 1))} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={size.w} height={size.h} fill={`url(#${id})`} />
      </Svg>}
      {children}
    </View>
  );
}
