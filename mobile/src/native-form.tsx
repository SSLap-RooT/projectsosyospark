import { KeyboardScrollView as ScrollView } from './keyboard-focus';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { FormField, CheckboxField, SelectField } from './forms';
import { Button, Card, Txt, styles } from './ui';
import { errorMessage } from './api-client';
import { useMessages, dateLocale } from './locale';

export type FormValues = Record<string, unknown>;
export type FormSpec = {
  name: string;
  label: string;
  kind?:
    | 'text'
    | 'textarea'
    | 'integer'
    | 'money'
    | 'email'
    | 'url'
    | 'phone'
    | 'select'
    | 'check'
    | 'datetime';
  options?:
    | readonly { id: string; name: string }[]
    | ((values: FormValues) => readonly { id: string; name: string }[]);
  hint?: string;
  maxLength?: number;
  visible?: (values: FormValues) => boolean;
  resets?: string[];
  disabled?: boolean | ((values: FormValues) => boolean);
  render?: (props: {
    value: unknown;
    values: FormValues;
    disabled: boolean;
    onChange: (value: unknown) => void;
    patch: (values: FormValues) => void;
  }) => React.ReactNode;
};
export function NativeForm({
  title,
  lead,
  fields,
  initial = {},
  submitLabel,
  onSubmit,
  embedded = false,
  onValuesChange,
  resetAfterSave = false,
}: {
  title: string;
  lead?: string;
  fields: readonly FormSpec[];
  initial?: FormValues;
  submitLabel?: string;
  onSubmit: (values: FormValues) => Promise<unknown>;
  embedded?: boolean;
  onValuesChange?: (values: FormValues) => void;
  resetAfterSave?: boolean;
}) {
  const m = useMessages();
  const [values, setValues] = useState<FormValues>(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState<string | null>(null),
    [errors, setErrors] = useState<Record<string, string>>({});
  const pending = useRef(false);
  const changed = useRef(onValuesChange);
  changed.current = onValuesChange;
  useEffect(() => {
    changed.current?.(values);
  }, [values]);
  const set = (name: string, value: unknown) =>
    setValues((old) => ({
      ...old,
      [name]: value,
      ...Object.fromEntries(
        (fields.find((field) => field.name === name)?.resets ?? []).map((key) => [key, '']),
      ),
    }));
  const submit = async () => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await onSubmit(values);
      if (resetAfterSave) setValues(initial);
    } catch (e) {
      if (e && typeof e === 'object' && 'issues' in e && Array.isArray(e.issues)) {
        const mapped: Record<string, string> = {};
        for (const issue of e.issues as { path: (string | number)[] }[])
          if (issue.path[0]) mapped[String(issue.path[0])] = 'Bu alanı kontrol et.';
        setErrors(mapped);
        setError('Bilgileri kontrol edip tekrar dene.');
      } else setError(errorMessage(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  const content = (
    <Card>
      <Txt large>{title}</Txt>
      {lead ? <Txt muted>{lead}</Txt> : null}
      {error ? <Txt>{error}</Txt> : null}
      {fields
        .filter((field) => !field.visible || field.visible(values))
        .map((field) => {
          const value = values[field.name];
          const disabled =
            busy ||
            (typeof field.disabled === 'function'
              ? field.disabled(values)
              : field.disabled === true);
          return (
            <View key={field.name} style={{ gap: 6 }}>
              {field.render ? (
                field.render({
                  value,
                  values,
                  disabled,
                  onChange: (next) => set(field.name, next),
                  patch: (next) => setValues((old) => ({ ...old, ...next })),
                })
              ) : field.kind === 'check' ? (
                <CheckboxField
                  value={value === true}
                  onChange={(next) => set(field.name, next)}
                  disabled={disabled}
                >
                  {field.label}
                </CheckboxField>
              ) : field.kind === 'select' ? (
                <SelectField
                  label={field.label}
                  value={String(value ?? '')}
                  options={[
                    { id: '', name: 'Seç' },
                    ...(typeof field.options === 'function'
                      ? field.options(values)
                      : (field.options ?? [])),
                  ]}
                  onChange={(next) => set(field.name, next)}
                  disabled={disabled}
                />
              ) : field.kind === 'datetime' ? (
                <DateTimeField
                  label={field.label}
                  value={String(value ?? '')}
                  disabled={disabled}
                  onChange={(next) => set(field.name, next)}
                />
              ) : (
                <FormField
                  label={field.label}
                  value={String(value ?? '')}
                  editable={!disabled}
                  multiline={field.kind === 'textarea'}
                  autoCapitalize={
                    field.kind === 'email' || field.kind === 'url' ? 'none' : 'sentences'
                  }
                  keyboardType={
                    field.kind === 'integer'
                      ? 'number-pad'
                      : field.kind === 'money'
                        ? 'decimal-pad'
                        : field.kind === 'email'
                          ? 'email-address'
                          : field.kind === 'phone'
                            ? 'phone-pad'
                            : 'default'
                  }
                  maxLength={field.maxLength}
                  onChangeText={(next) => set(field.name, next)}
                  error={errors[field.name]}
                />
              )}
              {field.hint ? <Txt muted>{field.hint}</Txt> : null}
              {field.kind === 'select' && errors[field.name] ? (
                <Txt>{errors[field.name]}</Txt>
              ) : null}
            </View>
          );
        })}
      <Button
        disabled={busy}
        title={busy ? m.infraLoading : (submitLabel ?? 'Kaydet')}
        onPress={() => void submit()}
      />
    </Card>
  );
  return embedded ? (
    content
  ) : (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      {content}
    </ScrollView>
  );
}

export function DateTimeField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  const [mode, setMode] = useState<'date' | 'time' | null>(null);
  const date = value && Number.isFinite(Date.parse(value)) ? new Date(value) : new Date();
  return (
    <View style={{ gap: 6 }}>
      <Txt>{label}</Txt>
      <View style={styles.row}>
        <Button
          secondary
          disabled={disabled}
          title={date.toLocaleDateString(dateLocale(), { timeZone: 'Europe/Istanbul' })}
          onPress={() => setMode('date')}
        />
        <Button
          secondary
          disabled={disabled}
          title={date.toLocaleTimeString(dateLocale(), {
            hour: '2-digit',
            minute: '2-digit',
            timeZone: 'Europe/Istanbul',
          })}
          onPress={() => setMode('time')}
        />
      </View>
      {mode ? (
        <DateTimePicker
          mode={mode}
          value={date}
          timeZoneName="Europe/Istanbul"
          onDismiss={() => setMode(null)}
          onValueChange={(_, selected) => {
            const next = new Date(selected);
            next.setSeconds(0, 0);
            setMode(null);
            onChange(next.toISOString());
          }}
        />
      ) : null}
    </View>
  );
}

export const text = (values: FormValues, name: string) => String(values[name] ?? '').trim();
export const optionalText = (values: FormValues, name: string) => text(values, name) || null;
export function integer(values: FormValues, name: string) {
  const value = text(values, name);
  return /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? Number(value) : Number.NaN;
}
