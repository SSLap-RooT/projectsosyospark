import React, { useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { IconCheck, IconChevronRight, IconEye, IconEyeOff, IconClose } from './icons';
import { useTheme } from './ui';
import { useKeyboardFocus } from './keyboard-focus';
import { translate, useLocale, dateLocale } from './locale';

export function FormField({
  label,
  error,
  hint,
  password = false,
  ...props
}: TextInputProps & { label: string; error?: string; hint?: string; password?: boolean }) {
  const c = useTheme();
  useLocale();
  const focus = useKeyboardFocus();
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ gap: 7 }}>
      <Text style={[f.label, { color: c.text }]}>{translate(label)}</Text>
      <View>
        <TextInput
          {...props}
          onFocus={(event) => {
            focus(event.nativeEvent.target);
            props.onFocus?.(event);
          }}
          secureTextEntry={password && !visible}
          accessibilityLabel={label}
          accessibilityHint={translate(error ?? hint ?? '')}
          style={[
            f.input,
            {
              color: c.text,
              backgroundColor: c.bg,
              borderColor: error ? '#BD374C' : c.border,
              paddingRight: password ? 52 : 12,
            },
            props.style,
          ]}
        />
        {password ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Şifreyi gizle' : 'Şifreyi göster'}
            accessibilityState={{ expanded: visible }}
            onPress={() => setVisible((v) => !v)}
            style={f.eye}
          >
            {visible ? (
              <IconEyeOff size={19} color={c.muted} />
            ) : (
              <IconEye size={19} color={c.muted} />
            )}
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[f.hint, { color: '#BD374C' }]}>
          {error}
        </Text>
      ) : hint ? (
        <Text style={[f.hint, { color: c.muted }]}>{translate(hint)}</Text>
      ) : null}
    </View>
  );
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Seç',
  disabled = false,
}: {
  label: string;
  value: string;
  options: { id: string; name: string }[];
  onChange: (id: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const c = useTheme();
  useLocale();
  const [open, setOpen] = useState(false),
    [query, setQuery] = useState('');
  return (
    <View style={{ gap: 5, flex: 1 }}>
      <Text style={[f.label, { color: c.text }]}>{translate(label)}</Text>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${options.find((o) => o.id === value)?.name ?? placeholder}`}
        accessibilityState={{ disabled, expanded: open }}
        onPress={() => {
          setQuery('');
          setOpen(true);
        }}
        style={[
          f.select,
          { backgroundColor: c.card, borderColor: c.border, opacity: disabled ? 0.5 : 1 },
        ]}
      >
        <Text numberOfLines={1} style={[f.text, { color: c.text, flex: 1 }]}>
          {options.find((o) => o.id === value)?.name ?? placeholder}
        </Text>
        <IconChevronRight size={16} color={c.muted} style={{ transform: [{ rotate: '90deg' }] }} />
      </Pressable>
      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={f.scrim}>
          <View accessibilityViewIsModal style={[f.sheet, { backgroundColor: c.card }]}>
            <View style={f.row}>
              <Text style={[f.label, { color: c.text, flex: 1 }]}>{translate(label)}</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Kapat"
                onPress={() => setOpen(false)}
                style={f.iconButton}
              >
                <IconClose color={c.text} size={22} />
              </Pressable>
            </View>
            <TextInput
              accessibilityLabel={`${label} ara`}
              value={query}
              onChangeText={setQuery}
              style={[f.input, { borderColor: c.border, color: c.text }]}
              placeholder="Ara"
              placeholderTextColor={c.muted}
            />
            <ScrollView keyboardShouldPersistTaps="handled">
              {[{ id: '', name: placeholder }, ...options]
                .filter((o) =>
                  o.name.toLocaleLowerCase('tr').includes(query.toLocaleLowerCase('tr')),
                )
                .map((o) => (
                  <Pressable
                    key={o.id}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: value === o.id }}
                    onPress={() => {
                      onChange(o.id);
                      setOpen(false);
                    }}
                    style={[f.option, { borderColor: c.border }]}
                  >
                    <Text style={[f.text, { color: c.text, flex: 1 }]}>{o.name}</Text>
                    {value === o.id ? <IconCheck size={18} color={c.link} /> : null}
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export function CheckboxField({
  value,
  onChange,
  children,
  disabled = false,
}: React.PropsWithChildren<{
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}>) {
  const c = useTheme();
  useLocale();
  return (
    <Pressable
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value, disabled }}
      onPress={() => onChange(!value)}
      style={f.checkRow}
    >
      <View
        style={[f.check, { backgroundColor: value ? c.accent : c.card, borderColor: c.border }]}
      >
        {value ? <IconCheck size={16} color={c.onAccent} /> : null}
      </View>
      <Text style={[f.hint, { color: c.text, flex: 1 }]}>{children}</Text>
    </Pressable>
  );
}

export function BirthDateField({
  value,
  onChange,
  disabled = false,
  error,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}) {
  const c = useTheme(),
    [open, setOpen] = useState(false);
  const parts = value.split('-').map(Number);
  const date =
    value && parts.length === 3
      ? new Date(parts[0]!, parts[1]! - 1, parts[2]!)
      : new Date(2000, 0, 1);
  return (
    <View style={{ gap: 7 }}>
      <Text style={[f.label, { color: c.text }]}>Doğum tarihi</Text>
      <Pressable
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Doğum tarihi: ${value || 'Seç'}`}
        onPress={() => setOpen(true)}
        style={[
          f.input,
          {
            backgroundColor: c.bg,
            borderColor: error ? '#BD374C' : c.border,
            justifyContent: 'center',
          },
        ]}
      >
        <Text style={[f.text, { color: value ? c.text : c.muted }]}>
          {value ? date.toLocaleDateString(dateLocale()) : 'gg.aa.yyyy'}
        </Text>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={[f.hint, { color: '#BD374C' }]}>
          {error}
        </Text>
      ) : null}
      {open ? (
        <DateTimePicker
          mode="date"
          value={date}
          maximumDate={new Date()}
          onDismiss={() => setOpen(false)}
          onValueChange={(_, selected) => {
            setOpen(false);
            onChange(
              `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}`,
            );
          }}
        />
      ) : null}
    </View>
  );
}

export const f = StyleSheet.create({
  label: { fontFamily: 'PlusJakartaSans', fontSize: 12, fontWeight: '700' },
  text: { fontFamily: 'PlusJakartaSans', fontSize: 14 },
  hint: { fontFamily: 'PlusJakartaSans', fontSize: 10, lineHeight: 16 },
  input: {
    fontFamily: 'PlusJakartaSans',
    fontSize: 16,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  eye: {
    position: 'absolute',
    right: 3,
    top: 2,
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  select: {
    minHeight: 44,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,.5)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '80%',
    padding: 20,
    paddingBottom: 32,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    gap: 12,
  },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  option: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  check: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
