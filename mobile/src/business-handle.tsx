import React from 'react';
import { businessHandleIssue, businessHandleSchema } from '@sosyospark/contracts';
import { FormField } from './forms';
import { Txt } from './ui';
import { useFeatureCopy } from './locale';

export function BusinessHandleField({
  value,
  onChange,
  disabled,
  current,
  error,
  application = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  current?: string;
  error?: string;
  application?: boolean;
}) {
  const t = useFeatureCopy('businessHandle');
  const issue = value ? businessHandleIssue(value) : null;
  const parsed = businessHandleSchema.safeParse(value);
  const handle = parsed.success ? parsed.data : 'adakahve';
  return (
    <>
      {current ? (
        <Txt muted>
          {t.current} @{current}
        </Txt>
      ) : null}
      <FormField
        label={t.label}
        value={value}
        onChangeText={onChange}
        editable={!disabled}
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        autoComplete="off"
        placeholder="adakahve"
        hint={[t.help, t.rules, current ? t.retained : application ? t.pending : ''].join(' ')}
        error={error || (issue ? t[issue] : undefined)}
      />
      {!issue ? (
        <Txt muted>
          {!parsed.success ? t.example + ' · ' : ''}@{handle} · sosyospark.com/isletmeler/{handle}
        </Txt>
      ) : null}
    </>
  );
}
