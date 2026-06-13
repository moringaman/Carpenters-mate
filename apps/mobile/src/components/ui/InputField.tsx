import React, { useState } from 'react';
import { View, Text, TextInput, KeyboardTypeOptions } from 'react-native';
import { useTheme } from '../../theme';

interface InputFieldProps {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  keyboardType?: KeyboardTypeOptions;
  error?: string;
  helperText?: string;
  disabled?: boolean;
  placeholder?: string;
}

export function InputField({ label, value, onChangeText, keyboardType, error, helperText, disabled, placeholder }: InputFieldProps) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: theme.spacing.sm }}>
      <Text style={{ fontSize: theme.typography.fontSize.sm, color: theme.colors.neutral[600], marginBottom: 4, fontWeight: theme.typography.fontWeight.medium }}>{label}</Text>
      <TextInput
        value={value} onChangeText={onChangeText} keyboardType={keyboardType}
        editable={!disabled} placeholder={placeholder}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={{
          height: theme.components.inputHeight.md, borderWidth: 1,
          borderColor: error ? theme.colors.error.DEFAULT : focused ? theme.colors.primary[500] : theme.colors.neutral[200],
          borderRadius: theme.radii.md, paddingHorizontal: theme.spacing.sm,
          fontSize: theme.typography.fontSize.md, color: theme.colors.neutral[900],
          backgroundColor: disabled ? theme.colors.neutral[100] : theme.colors.neutral[0],
        }}
      />
      {error && <Text style={{ color: theme.colors.error.DEFAULT, fontSize: theme.typography.fontSize.xs, marginTop: 2 }}>{error}</Text>}
      {helperText && !error && <Text style={{ color: theme.colors.neutral[500], fontSize: theme.typography.fontSize.xs, marginTop: 2 }}>{helperText}</Text>}
    </View>
  );
}
