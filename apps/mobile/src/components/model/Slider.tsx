import React, { useMemo, useRef, useState } from "react";
import { View, PanResponder, LayoutChangeEvent } from "react-native";

type Props = {
  value: number; // 0..1
  onChange: (v: number) => void;
  color: string;
  trackColor: string;
};

/** Minimal dependency-free 0..1 slider (tap or drag). */
export function Slider({ value, onChange, color, trackColor }: Props) {
  const [width, setWidth] = useState(1);
  const widthRef = useRef(1);
  const cb = useRef(onChange);
  cb.current = onChange;

  const set = (x: number) => cb.current(Math.min(1, Math.max(0, x / widthRef.current)));
  const responder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => set(e.nativeEvent.locationX),
    onPanResponderMove: (e) => set(e.nativeEvent.locationX),
  }), []);

  const onLayout = (e: LayoutChangeEvent) => {
    widthRef.current = e.nativeEvent.layout.width;
    setWidth(e.nativeEvent.layout.width);
  };

  const thumb = 26;
  return (
    <View onLayout={onLayout} {...responder.panHandlers} style={{ height: 36, justifyContent: "center" }}>
      <View pointerEvents="none" style={{ height: 8, borderRadius: 4, backgroundColor: trackColor }}>
        <View style={{ width: value * width, height: 8, borderRadius: 4, backgroundColor: color }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: value * width - thumb / 2,
          width: thumb, height: thumb, borderRadius: thumb / 2,
          backgroundColor: "#fff", borderWidth: 4, borderColor: color,
          shadowColor: "#8A5A3C", shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 3,
        }}
      />
    </View>
  );
}
