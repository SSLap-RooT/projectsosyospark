import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { type EventVenue } from '@sosyospark/contracts';
import { searchEventVenues } from './reference-api/events';
import { useFeatureCopy } from './locale';
import { Button, Txt } from './ui';
import { FormField } from './forms';

export function EventVenueField({
  value,
  disabled,
  onChange,
  onSelect,
}: {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onSelect: (venue: EventVenue) => void;
}) {
  const t = useFeatureCopy('eventForm'),
    [selected, setSelected] = useState(value),
    [results, setResults] = useState<EventVenue[]>([]),
    [status, setStatus] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setResults([]);
    setStatus('');
    if (disabled || value === selected || value.trim().length < 2) return () => controller.abort();
    setStatus(t.searching);
    const timer = setTimeout(
      () =>
        void searchEventVenues(value.trim(), controller.signal)
          .then((items) => {
            if (!controller.signal.aborted) {
              setResults(items);
              setStatus(items.length ? '' : t.noVenues);
            }
          })
          .catch(() => {
            if (!controller.signal.aborted) setStatus(t.searchFailed);
          }),
      250,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, selected, disabled, t]);
  return (
    <View style={{ gap: 6 }}>
      <FormField
        label={t.venue}
        value={value}
        editable={!disabled}
        maxLength={160}
        onChangeText={onChange}
        hint={t.venueHint}
      />
      {status ? <Txt muted>{status}</Txt> : null}
      {results.map((venue) => (
        <Button
          secondary
          key={venue.publicId}
          title={`${venue.displayName} · ${venue.districtName}${venue.addressText ? `\n${venue.addressText}` : ''}`}
          onPress={() => {
            setSelected(venue.displayName);
            setResults([]);
            setStatus('');
            onSelect(venue);
          }}
        />
      ))}
    </View>
  );
}
