'use client';

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createPortal } from 'react-dom';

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
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<CSSProperties>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selected = options.find((option) => option.value === value) ?? null;
  const normalizedQuery = normalize(query);
  const visibleOptions = useMemo(() => {
    if (!normalizedQuery) return options;
    return options.filter((option) => normalize(option.label).includes(normalizedQuery));
  }, [normalizedQuery, options]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event: PointerEvent) {
      if (
        !rootRef.current?.contains(event.target as Node) &&
        !popoverRef.current?.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  useLayoutEffect(() => {
    if (!open || disabled) return;
    function updatePosition() {
      const bounds = inputRef.current?.getBoundingClientRect();
      if (!bounds) return;
      const viewportTop = window.visualViewport?.offsetTop ?? 0;
      const viewportBottom = viewportTop + (window.visualViewport?.height ?? window.innerHeight);
      const below = viewportBottom - bounds.bottom - 8;
      const above = bounds.top - viewportTop - 8;
      const upwards = below < 180 && above > below;
      setPosition({
        left: bounds.left,
        width: bounds.width,
        top: upwards ? undefined : bounds.bottom + 6,
        bottom: upwards ? window.innerHeight - bounds.top + 6 : undefined,
        maxHeight: Math.max(44, Math.min(288, upwards ? above : below)),
      });
    }
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    window.visualViewport?.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      window.visualViewport?.removeEventListener('resize', updatePosition);
    };
  }, [open, disabled]);

  useEffect(() => {
    if (activeIndex >= 0) {
      document.getElementById(`${listId}-${activeIndex}`)?.scrollIntoView?.({ block: 'nearest' });
    }
  }, [activeIndex, listId]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(-1);
    }
  }, [open]);

  return (
    <div className="location-combobox" ref={rootRef}>
      <label className="location-combobox__label">
        <span>{label}</span>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open && !disabled}
          aria-controls={listId}
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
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
            setActiveIndex(-1);
            setOpen(true);
          }}
          onBlur={(event) => {
            if (!popoverRef.current?.contains(event.relatedTarget as Node)) setOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              setOpen(false);
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) =>
                Math.max(
                  0,
                  Math.min(visibleOptions.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)),
                ),
              );
            } else if (event.key === 'Enter' && open) {
              event.preventDefault();
              const option = visibleOptions[activeIndex];
              if (option) {
                onValueChange(option.value);
                setOpen(false);
              }
            }
          }}
        />
      </label>
      {open && !disabled
        ? createPortal(
            <div className="location-combobox__popover" ref={popoverRef} style={position}>
              <div
                id={listId}
                role="listbox"
                className="location-combobox__list"
                aria-label={label}
              >
                {visibleOptions.map((option, index) => (
                  <button
                    key={option.value}
                    id={`${listId}-${index}`}
                    type="button"
                    role="option"
                    tabIndex={-1}
                    aria-selected={option.value === value}
                    className={
                      option.value === value || index === activeIndex ? 'is-selected' : undefined
                    }
                    onPointerDown={(event) => event.preventDefault()}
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
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function normalize(value: string): string {
  return value
    .toLocaleLowerCase('tr-TR')
    .normalize('NFKD')
    .replace(/\p{Mark}/gu, '');
}
