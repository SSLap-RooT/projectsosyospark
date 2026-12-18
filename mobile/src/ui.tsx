import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import {
  Alert,
  Appearance,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  type TextInputProps,
} from 'react-native';
import { errorMessage } from './api-client';
import { useLocale, translate } from './locale';
import { useKeyboardFocus } from './keyboard-focus';

const light = {
  bg: '#EAF0F7',
  card: '#FFFFFF',
  text: '#233247',
  muted: '#4F6178',
  border: '#DCE4EE',
  accent: '#50B5FF',
  onAccent: '#10344B',
  link: '#164B72',
};
const dark = {
  bg: '#171A20',
  card: '#22262E',
  text: '#EDF2FB',
  muted: '#BECBDD',
  border: '#3C4350',
  accent: '#50B5FF',
  onAccent: '#10344B',
  link: '#9BD7FF',
};
const Theme = createContext(light);
type ThemeMode = 'light' | 'dark' | 'system';
const ThemeControl = createContext<{
  dark: boolean;
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}>({ dark: false, mode: 'system', setMode: () => {} });
export const useTheme = () => useContext(Theme);
export const useThemeControl = () => useContext(ThemeControl);
export function ThemeProvider({ children }: React.PropsWithChildren) {
  const scheme = useColorScheme();
  const [mode, updateMode] = useState<ThemeMode>('light');
  useEffect(() => {
    void SecureStore.getItemAsync('sosyospark.theme')
      .then((value) => {
        if (value === 'light' || value === 'dark' || value === 'system') updateMode(value);
      })
      .catch(() => {});
  }, []);
  const isDark = mode === 'dark' || (mode === 'system' && scheme === 'dark');
  useEffect(() => {
    Appearance.setColorScheme(mode === 'system' ? 'auto' : mode);
  }, [mode]);
  const setMode = useCallback((value: ThemeMode) => {
    updateMode(value);
    void SecureStore.setItemAsync('sosyospark.theme', value).catch(() => {});
  }, []);
  return (
    <ThemeControl.Provider value={{ dark: isDark, mode, setMode }}>
      <Theme.Provider value={isDark ? dark : light}>{children}</Theme.Provider>
    </ThemeControl.Provider>
  );
}
export function Txt({
  children,
  muted = false,
  large = false,
  bold = false,
  translateText = false,
}: React.PropsWithChildren<{
  muted?: boolean;
  large?: boolean;
  bold?: boolean;
  translateText?: boolean;
}>) {
  const c = useTheme();
  useLocale();
  return (
    <Text
      style={{
        color: muted ? c.muted : c.text,
        fontFamily: 'PlusJakartaSans',
        fontSize: large ? 20 : 14,
        lineHeight: large ? 28 : 23,
        fontWeight: bold ? '700' : large ? '600' : '400',
      }}
    >
      {translateText && typeof children === 'string' ? translate(children) : children}
    </Text>
  );
}
export function Card({ children }: React.PropsWithChildren) {
  const c = useTheme();
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      {children}
    </View>
  );
}
export function Button({
  title,
  onPress,
  disabled = false,
  secondary = false,
}: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const c = useTheme();
  useLocale();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? c.card : c.accent,
          borderColor: c.accent,
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text
        style={{
          color: secondary ? c.link : c.onAccent,
          fontFamily: 'PlusJakartaSans',
          fontWeight: '600',
          textAlign: 'center',
          fontSize: 14,
        }}
      >
        {translate(title)}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useTheme();
  const focus = useKeyboardFocus();
  return (
    <View style={{ gap: 6 }}>
      <Txt>{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...props}
        onFocus={(event) => {
          focus(event.nativeEvent.target);
          props.onFocus?.(event);
        }}
        style={[
          styles.input,
          {
            color: c.text,
            backgroundColor: c.card,
            borderColor: c.border,
            fontFamily: 'PlusJakartaSans',
          },
          props.multiline && { minHeight: 100, textAlignVertical: 'top' },
        ]}
      />
    </View>
  );
}
export function useAction() {
  const [busy, setBusy] = useState(false);
  const running = React.useRef(false);
  const run = async (action: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } catch (error) {
      Alert.alert('SosyoSpark', errorMessage(error));
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return { busy, run };
}
export const styles = StyleSheet.create({
  card: { padding: 16, marginBottom: 12, borderWidth: 1, borderRadius: 8, gap: 12 },
  button: {
    minHeight: 44,
    borderRadius: 5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    justifyContent: 'center',
  },
  input: { minHeight: 48, borderWidth: 1, borderRadius: 5, padding: 12, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  page: { padding: 16, paddingBottom: 32, gap: 6 },
  image: { width: '100%', aspectRatio: 1.5, borderRadius: 12, backgroundColor: '#DCE4EE' },
});
