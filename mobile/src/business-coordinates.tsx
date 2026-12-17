import React, { useState } from 'react';
import { Alert } from 'react-native';
import { parseBusinessCoordinates, type MapPoint } from '@sosyospark/contracts';
import { Button, Field, Txt } from './ui';
import { CheckboxField } from './forms';
import type { FormSpec } from './native-form';

export type ConfirmedPoint = MapPoint & { confirmed: true };
export function BusinessCoordinates({
  disabled,
  initial = '',
  onPreview,
  onChange,
}: {
  disabled?: boolean;
  initial?: string;
  onPreview?: (p: MapPoint | null) => void;
  onChange?: (point: ConfirmedPoint | null) => void;
}) {
  const [text, setText] = useState(initial);
  const [checked, setChecked] = useState(false);
  const point = parseBusinessCoordinates(text);
  return (
    <>
      <Field
        label="Google Haritalar koordinatları"
        value={text}
        editable={!disabled}
        placeholder="40.651099552001, 35.81629872977837"
        autoCorrect={false}
        maxLength={80}
        onChangeText={(value) => {
          setText(value);
          setChecked(false);
          onChange?.(null);
          onPreview?.(parseBusinessCoordinates(value));
        }}
      />
      <Button
        secondary
        title="Koordinatı nasıl kopyalarım?"
        onPress={() =>
          Alert.alert(
            'Google Haritalar’dan kopyala',
            'Bilgisayarda müşteriye açık girişe sağ tıkla. Üstteki iki sayıya tıklayarak kopyala. Telefonda haritada girişe basılı tutup iğne bırak ve koordinatları kopyala.\n\nEnlem, boylam sırasıyla yapıştır. Örnek: 40.651099552001, 35.81629872977837\n\nEv adresi veya özel alan paylaşma.',
          )
        }
      />
      {text && !point ? (
        <Txt>Türkiye’de bir nokta gir. Ondalıklar için nokta, iki sayı arasında virgül kullan.</Txt>
      ) : null}
      {onChange ? (
        <CheckboxField
          value={checked}
          disabled={!!disabled || !point}
          onChange={(value) => {
            setChecked(value);
            onChange(value && point ? { ...point, confirmed: true } : null);
          }}
        >
          Müşteri girişini doğruluyorum. İşletme etkinleşince bu nokta haritada gösterilsin. Sonraki
          değişiklikler yönetici onayı gerektirir.
        </CheckboxField>
      ) : null}
    </>
  );
}
export const locationField: FormSpec = {
  name: 'mapLocation',
  label: 'İşletme konumu',
  render: ({ onChange, disabled }) => (
    <BusinessCoordinates disabled={disabled} onChange={onChange} />
  ),
};
