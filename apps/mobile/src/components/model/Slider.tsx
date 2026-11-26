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

  const thumb = 24;
  return (
    <View onLayout={onLayout} {...responder.panHandlers} style={{ height: 36, justifyContent: "center" }}>
      <View pointerEvents="none" style={{ height: 6, borderRadius: 3, backgroundColor: trackColor }}>
        <View style={{ width: value * width, height: 6, borderRadius: 3, backgroundColor: color }} />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: value * width - thumb / 2,
          width: thumb, height: thumb, borderRadius: thumb / 2,
          backgroundColor: "#fff", borderWidth: 3, borderColor: color,
        }}
      />
    </View>
  );
}
