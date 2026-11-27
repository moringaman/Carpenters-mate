import React from 'react';
import { StyleSheet, View, ViewStyle, StyleProp } from 'react-native';
import { useTheme } from '../../theme';
import { Gradient } from './Gradient';

/** Full-screen warm backdrop: off-white fading into a peach/orange wash at the bottom. */
export function Backdrop({ style, children }: { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const { gradients, colors } = useTheme();
  return (
    <View style={[{ flex: 1, backgroundColor: colors.background }, style]}>
      <Gradient colors={gradients.backdrop} locations={[0, 0.55, 0.85, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  );
}
