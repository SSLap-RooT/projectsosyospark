'use client';

import type { ReactNode } from 'react';
import { FilterSelect } from '../../components/filter-select';
import { Panel } from '../../components/ui';
import type { Messages } from '../locale';

/*
 * Yönetim listelerinin üstündeki filtre şeridi.
 *
 * `FilterSelect` ve `.adm-filterbar` stil sınıfı tanımlıydı ama hiçbir sayfa
 * kullanmıyordu; filtreleme yalnızca kullanıcı listesinde elle yazılmıştı.
 */

export interface AdminFilter {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

export function AdminFilterBar({
  filters,
  actions,
}: {
  filters: AdminFilter[];
  actions?: ReactNode;
}) {
  return (
    <Panel padded>
      <div className="adm-filterbar">
        {filters.map((filter) => (
          <FilterSelect
            key={filter.id}
            label={filter.label}
            value={filter.value}
            options={filter.options}
            onChange={filter.onChange}
          />
        ))}
        {actions ? <div className="ss-btn-row adm-filterbar__actions">{actions}</div> : null}
      </div>
    </Panel>
  );
}

/**
 * Zod enum değerlerinden yerelleştirilmiş `<option>` listesi üretir.
 * Karşılığı olmayan bir değer ham kod olarak gösterilmez.
 */
export function statusOptions(
  values: readonly string[],
  messages: Messages,
  allLabel: string,
  unknownLabel: string,
): { value: string; label: string }[] {
  return [
    { value: '', label: allLabel },
    ...values.map((value) => ({
      value,
      label: messages.states[value] ?? unknownLabel,
    })),
  ];
}
