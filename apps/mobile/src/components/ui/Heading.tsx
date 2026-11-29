import React from 'react';
import { Text, TextStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';

interface HeadingProps {
  /** Light italic lead-in, e.g. "Configure your" */
  light?: string;
  /** Bold italic emphasis, e.g. "Box Sash Window" */
  bold: string;
  size?: number;
  style?: StyleProp<TextStyle>;
}

/** Display heading mixing light italic with bold italic. */
export function Heading({ light, bold, size, style }: HeadingProps) {
  const { colors, typography } = useTheme();
  const fs = size ?? typography.fontSize['3xl'];
  return (
    <Text style={[{ fontSize: fs, lineHeight: fs * 1.15, color: colors.text, letterSpacing: -0.5, fontStyle: 'italic' }, style]}>
      {light ? <Text style={{ fontWeight: typography.fontWeight.light }}>{light} </Text> : null}
      <Text style={{ fontWeight: typography.fontWeight.heavy }}>{bold}</Text>
    </Text>
  );
}
