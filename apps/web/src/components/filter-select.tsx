'use client';

import { useId } from 'react';

/** Native popup list: keyboard accessible and uses the mobile system picker. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; disabled?: boolean }[];
}) {
  const id = useId();
  return (
    <div className="ss-field ss-filter-select">
      <label className="ss-field__label" htmlFor={id}>
        {label}
      </label>
      <select
        id={id}
        className="ss-select-trigger"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
