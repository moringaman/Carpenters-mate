import { useWindowDimensions } from 'react-native';

export function useIsTablet(): boolean {
  const { width } = useWindowDimensions();
  return width >= 768;
}

export function useLayout() {
  const { width, height } = useWindowDimensions();
  return { isTablet: width >= 768, width, height };
}
