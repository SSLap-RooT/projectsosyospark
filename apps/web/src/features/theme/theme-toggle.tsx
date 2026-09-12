'use client';

import { cn } from '@sosyospark/ui';
import type { ThemePreference } from '@sosyospark/contracts';
import { IconMoon, IconSun } from '../../components/icons';
import { useTheme } from './theme-provider';

const OPTIONS: { value: ThemePreference; Icon: typeof IconSun; label: Record<string, string> }[] = [
  { value: 'light', Icon: IconSun, label: { tr: 'Açık', en: 'Light', de: 'Hell' } },
  { value: 'dark', Icon: IconMoon, label: { tr: 'Koyu', en: 'Dark', de: 'Dunkel' } },
];

const TOGGLE_LABEL = {
  toDark: { tr: 'Koyu temaya geç', en: 'Switch to dark theme', de: 'Zum dunklen Thema wechseln' },
  toLight: { tr: 'Açık temaya geç', en: 'Switch to light theme', de: 'Zum hellen Thema wechseln' },
  group: { tr: 'Tema', en: 'Theme', de: 'Thema' },
};

export function ThemeToggle({
  locale = 'tr',
  variant = 'segmented',
}: {
  locale?: 'tr' | 'en' | 'de';
  variant?: 'segmented' | 'icon';
}) {
  const { preference, resolved, setPreference, toggle } = useTheme();

  if (variant === 'icon') {
    const goingDark = resolved !== 'dark';
    return (
      <button
        type="button"
        className="app-iconbtn"
        aria-label={goingDark ? TOGGLE_LABEL.toDark[locale] : TOGGLE_LABEL.toLight[locale]}
        aria-pressed={resolved === 'dark'}
        onClick={toggle}
      >
        {resolved === 'dark' ? <IconSun size={22} /> : <IconMoon size={22} />}
      </button>
    );
  }

  return (
    <div className="theme-toggle" role="radiogroup" aria-label={TOGGLE_LABEL.group[locale]}>
      {OPTIONS.map((option) => {
        const selected = preference === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            className={cn('theme-toggle__option', selected ? 'is-active' : undefined)}
            onClick={() => setPreference(option.value)}
          >
            <option.Icon size={18} />
            <span>{option.label[locale]}</span>
          </button>
        );
      })}
    </div>
  );
}
