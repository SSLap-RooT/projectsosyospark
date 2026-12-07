import Link from 'next/link';
import type { PublicNewsCard } from '@sosyospark/contracts';
import { IconDocument } from '../../components/icons';
import { formatDateTime } from '../../components/format';
import { authPath } from '../auth/routes';
import type { Locale } from '../locale';
import { editorialCategoryNames } from './editorial-copy';
import styles from './public-news.module.css';

export const publicNewsCopy = {
  tr: {
    title: 'Yerel haberler',
    description: 'Şehirlerden haberler, duyurular ve topluluk hikâyeleri.',
    archive: 'Haber arşivi',
    allProvinces: 'Tüm iller',
    allCategories: 'Tüm kategoriler',
    province: 'İl',
    category: 'Kategori',
    filter: 'Filtrele',
    next: 'Daha eski haberler',
    empty: 'Bu seçim için yayımlanmış haber yok.',
    published: 'Yayın',
    updated: 'Güncelleme',
    source: 'Kaynak',
    byline: 'Yayımlayan',
    profileArticles: 'Yayımladığı haberler',
    illustration: 'Yapay zekâ ile üretilen temsili görsel',
  },
  en: {
    title: 'Local news',
    description: 'News, announcements and community stories from Türkiye.',
    archive: 'News archive',
    allProvinces: 'All provinces',
    allCategories: 'All categories',
    province: 'Province',
    category: 'Category',
    filter: 'Filter',
    next: 'Older stories',
    empty: 'There are no published stories for this selection.',
    published: 'Published',
    updated: 'Updated',
    source: 'Source',
    byline: 'Published by',
    profileArticles: 'Published articles',
    illustration: 'AI-generated illustration',
  },
  de: {
    title: 'Lokale Nachrichten',
    description: 'Nachrichten, Bekanntmachungen und Geschichten aus der Türkei.',
    archive: 'Nachrichtenarchiv',
    allProvinces: 'Alle Provinzen',
    allCategories: 'Alle Kategorien',
    province: 'Provinz',
    category: 'Kategorie',
    filter: 'Filtern',
    next: 'Ältere Artikel',
    empty: 'Für diese Auswahl gibt es keine veröffentlichten Artikel.',
    published: 'Veröffentlicht',
    updated: 'Aktualisiert',
    source: 'Quelle',
    byline: 'Veröffentlicht von',
    profileArticles: 'Veröffentlichte Artikel',
    illustration: 'KI-generierte Illustration',
  },
} as const;

export function newsArchivePath(locale: Locale, options: Record<string, string | undefined> = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) if (value) query.set(key, value);
  return `${authPath(locale, 'publicNews')}${query.size ? `?${query}` : ''}`;
}

export function NewsCards({
  items,
  locale,
  featured = false,
}: {
  items: PublicNewsCard[];
  locale: Locale;
  featured?: boolean;
}) {
  return (
    <ul className={featured ? `${styles.grid} ${styles.featuredGrid}` : styles.grid}>
      {items.map((item, index) => (
        <li key={item.slug} className={featured && index === 0 ? styles.featured : undefined}>
          <Link className={styles.card} href={`/haberler/${item.slug}`}>
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt=""
                loading={featured && index === 0 ? 'eager' : 'lazy'}
                width={640}
                height={360}
              />
            ) : (
              <div className={styles.imagePlaceholder} aria-hidden="true">
                <IconDocument size={30} />
              </div>
            )}
            <div className={styles.content}>
              <span className={styles.meta}>{item.provinceName}</span>
              <span className="ss-tag ss-tag--brand">
                {editorialCategoryNames[locale][item.category]}
              </span>
              <h3 lang="tr">{item.title}</h3>
              {item.summary ? <p lang="tr">{item.summary}</p> : null}
              <div className={styles.cardMeta}>
                <span>
                  {item.publisherDisplayName ??
                    (item.publisherUsername ? `@${item.publisherUsername}` : 'SosyoSpark')}
                </span>
                <time dateTime={item.publishedAt}>{formatDateTime(item.publishedAt, locale)}</time>
              </div>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function PublicNewsSection({
  items,
  locale,
  province,
}: {
  items: PublicNewsCard[];
  locale: Locale;
  province?: string;
}) {
  const t = publicNewsCopy[locale];
  return (
    <section className={styles.section}>
      <div className={styles.sectionHead}>
        <h2>{t.title}</h2>
        <Link className="ss-link" href={newsArchivePath(locale, { province })}>
          {t.archive}
        </Link>
      </div>
      {items.length ? <NewsCards items={items} locale={locale} /> : null}
    </section>
  );
}
