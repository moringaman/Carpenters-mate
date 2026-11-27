import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity } from 'react-native';
import { useTheme } from '../../theme';

interface DimensionInputProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: 'mm' | 'inches';
  min?: number;
  max?: number;
}

export function DimensionInput({ label, value, onChange, unit = 'mm', min, max }: DimensionInputProps) {
  const theme = useTheme();
  const [displayUnit, setDisplayUnit] = useState<'mm' | 'inches'>(unit);
  const displayValue = displayUnit === 'inches' ? (value / 25.4).toFixed(2) : String(value);
  const handleChange = (text: string) => {
    const num = parseFloat(text);
    if (isNaN(num)) return;
    const mmValue = displayUnit === 'inches' ? Math.round(num * 25.4) : Math.round(num);
    if (min !== undefined && mmValue < min) return;
    if (max !== undefined && mmValue > max) return;
    onChange(mmValue);
  };
  return (
    <View style={{ marginBottom: theme.spacing.sm }}>
      <Text style={{ fontSize: theme.typography.fontSize.sm, color: theme.colors.neutral[600], marginBottom: 4, fontWeight: theme.typography.fontWeight.medium }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <TextInput
          value={displayValue} onChangeText={handleChange} keyboardType="decimal-pad"
          style={{ flex: 1, height: theme.components.inputHeight.md, borderWidth: 1, borderColor: theme.colors.inputBorder, backgroundColor: theme.colors.input, borderRadius: theme.radii.md, paddingHorizontal: theme.spacing.md, fontSize: theme.typography.fontSize.md, color: theme.colors.neutral[900] }}
        />
        <TouchableOpacity onPress={() => setDisplayUnit(u => u === 'mm' ? 'inches' : 'mm')} style={{ marginLeft: theme.spacing.xs, paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.xs, backgroundColor: theme.colors.peach[100], borderRadius: theme.radii.full }}>
          <Text style={{ fontSize: theme.typography.fontSize.sm, color: theme.colors.neutral[600] }}>{displayUnit}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
