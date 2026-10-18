'use client';

import type { Locale } from '../locale';
import { IconCalendar, IconChevronRight, IconEdit, IconMegaphone } from '../../components/icons';
import styles from './share-kind-picker.module.css';
import { newsCopy } from '../news/news-copy';

export const shareKindCopy = {
  tr: {
    free: 'Serbest paylaşım',
    event: 'Etkinlik paylaşımı',
    freeHint: 'Bir ilgi alanını seçerek paylaş',
    eventHint: 'Katılımın onaylanan etkinliklerden birini seç',
    empty: 'Paylaşım yapabileceğin, katılımı onaylanmış bir etkinlik bulunmuyor.',
    back: 'Geri',
    changeInterest: 'İlgi alanını değiştir',
  },
  en: {
    free: 'Free post',
    event: 'Event post',
    freeHint: 'Choose an interest to post about',
    eventHint: 'Choose an event with approved attendance',
    empty: 'You have no eligible events with approved attendance.',
    back: 'Back',
    changeInterest: 'Change interest',
  },
  de: {
    free: 'Freier Beitrag',
    event: 'Veranstaltungsbeitrag',
    freeHint: 'Wähle ein Interesse für deinen Beitrag',
    eventHint: 'Wähle eine Veranstaltung mit bestätigter Teilnahme',
    empty: 'Es gibt keine berechtigte Veranstaltung mit bestätigter Teilnahme.',
    back: 'Zurück',
    changeInterest: 'Interesse ändern',
  },
} as const;

export function ShareKindPicker({
  locale,
  quota,
  onSelect,
}: {
  locale: Locale;
  quota: string;
  onSelect: (kind: 'free' | 'events' | 'news') => void;
}) {
  const t = shareKindCopy[locale];
  return (
    <div className={styles.list}>
      <button type="button" onClick={() => onSelect('news')} className={styles.option}>
        <IconMegaphone size={20} />
        <span>
          <strong>{newsCopy[locale].title}</strong>
          <small>{newsCopy[locale].hint}</small>
        </span>
        <IconChevronRight size={18} />
      </button>
      <button type="button" onClick={() => onSelect('events')} className={styles.option}>
        <IconCalendar size={20} />
        <span>
          <strong>{t.event}</strong>
          <small>{t.eventHint}</small>
        </span>
        <IconChevronRight size={18} />
      </button>
      <button type="button" onClick={() => onSelect('free')} className={styles.option}>
        <IconEdit size={20} />
        <span>
          <strong>{t.free}</strong>
          <small>{t.freeHint}</small>
          {quota ? <small>{quota}</small> : null}
        </span>
        <IconChevronRight size={18} />
      </button>
    </div>
  );
}
