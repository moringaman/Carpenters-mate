import React, { useEffect, useRef } from 'react';
import { View, Animated, ActivityIndicator } from 'react-native';
import { useTheme } from '../../theme';

interface LoadingStateProps {
  variant?: 'skeleton-card' | 'skeleton-list' | 'spinner-fullscreen';
}

export function LoadingState({ variant = 'spinner-fullscreen' }: LoadingStateProps) {
  const theme = useTheme();
  const opacity = useRef(new Animated.Value(0.3)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true }),
    ])).start();
  }, [opacity]);
  if (variant === 'spinner-fullscreen') {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator size="large" color={theme.colors.primary[500]} /></View>;
  }
  const skeletonStyle = { backgroundColor: theme.colors.neutral[200], borderRadius: theme.radii.md };
  if (variant === 'skeleton-card') {
    return <Animated.View style={[{ height: 80, margin: theme.spacing.sm, ...skeletonStyle }, { opacity }]} />;
  }
  return (
    <View style={{ padding: theme.spacing.md }}>
      {[1, 2, 3].map(i => <Animated.View key={i} style={[{ height: 20, marginBottom: theme.spacing.sm, ...skeletonStyle }, { opacity }]} />)}
    </View>
  );
}
