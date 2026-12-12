import React, { useEffect, useState } from 'react';
import { provincesResponseSchema, districtsResponseSchema } from '@sosyospark/contracts';
import { api } from './runtime';
import { NativeForm, type FormSpec, type FormValues } from './native-form';
import { Query } from './screen-kit';
import { Card, Txt } from './ui';
import { errorMessage } from './api-client';

export function GeoForm({
  fields,
  initial,
  ...props
}: Omit<React.ComponentProps<typeof NativeForm>, 'fields' | 'onValuesChange'> & {
  fields: readonly FormSpec[];
  initial?: FormValues;
}) {
  const [province, setProvince] = useState(String(initial?.provinceId ?? '')),
    [districts, setDistricts] = useState<{ id: string; name: string }[]>([]),
    [error, setError] = useState<unknown>(null);
  useEffect(() => {
    const controller = new AbortController();
    setDistricts([]);
    setError(null);
    if (province)
      void api(
        `/api/v1/locations/provinces/${encodeURIComponent(province)}/districts`,
        { signal: controller.signal },
        districtsResponseSchema.parse,
      )
        .then((data) => {
          if (!controller.signal.aborted) setDistricts(data.districts);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(e);
        });
    return () => controller.abort();
  }, [province]);
  return (
    <Query
      embedded
      identity="province-catalog"
      load={() => api('/api/v1/locations/provinces', {}, provincesResponseSchema.parse)}
    >
      {(data) => (
        <>
          {error ? (
            <Card>
              <Txt>{errorMessage(error)}</Txt>
            </Card>
          ) : null}
          <NativeForm
            {...props}
            initial={initial}
            onValuesChange={(values) => setProvince(String(values.provinceId ?? ''))}
            fields={[
              ...fields,
              {
                name: 'provinceId',
                label: 'İl',
                kind: 'select',
                resets: ['districtId'],
                options: data.provinces,
              },
              { name: 'districtId', label: 'İlçe', kind: 'select', options: districts },
            ]}
          />
        </>
      )}
    </Query>
  );
}
