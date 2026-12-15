// Author: RAUSHAN KUMAR CHAUDHARY
import React, { type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { colors, radii, spacing } from '@/lib/theme';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export interface TextFieldProps extends Omit<TextInputProps, 'onChange'> {
  label?: string;
  error?: string | null;
  hint?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Explicit HTML input `name` attribute on Web for reliable autofill disambiguation. */
  webName?: string;
  /** Explicit HTML input `autocomplete` attribute on Web (e.g. "email", "current-password", "off"). */
  webAutoComplete?: string;
  /** Explicit HTML input `type` attribute on Web (e.g. "email", "url", "text"). */
  webType?: string;
  /** Tell password managers (1Password, LastPass, Bitwarden) to ignore non-credential inputs on Web. */
  webIgnorePasswordManagers?: boolean;
}

export function TextField({
  label,
  error,
  hint,
  leading,
  trailing,
  style,
  webName,
  webAutoComplete,
  webType,
  webIgnorePasswordManagers,
  ...inputProps
}: TextFieldProps) {
  const inputBoxRef = useRef<React.ComponentRef<typeof View> | null>(null);

  // Run on every commit (no deps array) because React DOM's `updateInput` strips
  // the `name` attribute whenever `react-native-web`'s `TextInput` omits `name` from its props.
  useIsomorphicLayoutEffect(() => {
    if (Platform.OS !== 'web') return;
    const box = inputBoxRef.current as unknown as HTMLElement | null;
    const el =
      (box && typeof box.querySelector === 'function'
        ? (box.querySelector('input, textarea') as HTMLInputElement | null)
        : null) ??
      (inputProps.nativeID && typeof document !== 'undefined'
        ? (document.getElementById(inputProps.nativeID) as HTMLInputElement | null)
        : null);
    if (!el || typeof el.setAttribute !== 'function') return;
    if (webName && el.getAttribute('name') !== webName) {
      el.setAttribute('name', webName);
    }
    if (webAutoComplete && el.getAttribute('autocomplete') !== webAutoComplete) {
      el.setAttribute('autocomplete', webAutoComplete);
    }
    if (webType && !inputProps.secureTextEntry && el.getAttribute('type') !== webType) {
      el.setAttribute('type', webType);
    }
    if (webIgnorePasswordManagers && el.getAttribute('data-lpignore') !== 'true') {
      el.setAttribute('data-lpignore', 'true');
      el.setAttribute('data-1p-ignore', 'true');
      el.setAttribute('data-bwignore', 'true');
      el.setAttribute('data-form-type', 'other');
    }
  });

  return (
    <View style={styles.wrapper}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View ref={inputBoxRef} style={[styles.inputBox, Boolean(error) && styles.inputBoxError]}>
        {leading ? <View style={styles.adornment}>{leading}</View> : null}
        <TextInput
          accessibilityLabel={inputProps.accessibilityLabel ?? label}
          placeholderTextColor={colors.muted}
          style={[styles.input, style]}
          {...inputProps}
        />
        {trailing ? <View style={styles.adornment}>{trailing}</View> : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    color: colors.ink2,
    fontSize: 13,
    fontWeight: '600',
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    backgroundColor: colors.field,
    borderColor: colors.lineStrong,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  inputBoxError: {
    borderColor: colors.red,
  },
  adornment: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    color: colors.ink,
    fontSize: 15,
    paddingVertical: spacing.sm,
  },
  error: {
    color: colors.red,
    fontSize: 13,
  },
  hint: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 18,
  },
});
