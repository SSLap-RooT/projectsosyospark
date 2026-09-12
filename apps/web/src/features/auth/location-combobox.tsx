'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export interface LocationComboboxOption {
  value: string;
  label: string;
}

export interface LocationComboboxProps {
  label: string;
  options: LocationComboboxOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}

export function LocationCombobox({
  label,
  options,
  value,
  onValueChange,
  placeholder = 'Seçiniz',
  disabled = false,
  required = false,
}: LocationComboboxProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? null;
  const normalizedQuery = normalize(query);
  const visibleOptions = useMemo(() => {
    if (!normalizedQuery) return options;
    return options.filter((option) => normalize(option.label).includes(normalizedQuery));
  }, [normalizedQuery, options]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setQuery('');
    }
  }, [open]);

  return (
    <div className="location-combobox" ref={rootRef}>
      <label className="location-combobox__label">
        <span>{label}</span>
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${inputId(label)}-listbox`}
          aria-autocomplete="list"
          autoComplete="off"
          required={required}
          disabled={disabled}
          placeholder={placeholder}
          value={open ? query : (selected?.label ?? '')}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setOpen(false);
            }
          }}
        />
      </label>
      {open && !disabled ? (
        <div className="location-combobox__popover">
          <div
            id={`${inputId(label)}-listbox`}
            role="listbox"
            className="location-combobox__list"
            aria-label={label}
          >
            {visibleOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                className={option.value === value ? 'is-selected' : undefined}
                onClick={() => {
                  onValueChange(option.value);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            ))}
            {visibleOptions.length === 0 ? (
              <span className="location-combobox__empty">Sonuç yok</span>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '');
}

function inputId(label: string): string {
  return `location-${label.toLocaleLowerCase('tr-TR').replace(/[^a-z0-9]+/gi, '-')}`;
}
