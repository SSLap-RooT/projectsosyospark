import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  editorialCategories,
  publicNewsQuerySchema,
  type PublicNewsQuery,
} from '@sosyospark/contracts';
import { PageHeader } from '../../components/ui';
import { fetchSession } from '../auth/session';
import { getMessages, type Locale } from '../locale';
import { loadCityList } from '../public/public-list-fetch';
import { ShellFrame } from '../shell/shell-frame';
import { editorialCategoryNames } from './editorial-copy';
import { NewsCards, newsArchivePath, publicNewsCopy } from './public-news';
import { loadPublicNews } from './public-news-fetch';
import styles from './public-news.module.css';

export async function NewsFrame({ locale, children }: { locale: Locale; children: ReactNode }) {
  const session = await fetchSession();
  const user = session.authenticated ? session.user : null;
  return (
    <ShellFrame
      messages={getMessages(locale)}
      locale={locale}
      provinceLabel={user?.location?.provinceName ?? ''}
      districtLabel={user?.location?.districtName ?? ''}
      homeHref={locale === 'tr' ? '/' : `/${locale}`}
      active="publicNews"
      user={user?.profile ?? null}
      isAdmin={user ? user.platformRole !== 'standard_user' : false}
      {...(user?.accountKind === 'member' ? { composeUser: user } : {})}
    >
      {children}
    </ShellFrame>
  );
}

export type NewsSearchParams = Record<string, string | string[] | undefined>;

export async function NewsArchiveRoute({
  locale,
  params,
}: {
  locale: Locale;
  params: NewsSearchParams;
}) {
  const t = publicNewsCopy[locale];
  const input = {
    province: params.province || undefined,
    category: params.category || undefined,
    before: params.before,
    beforeSlug: params.beforeSlug,
  };
  const parsed = publicNewsQuerySchema.safeParse(input);
  const query: PublicNewsQuery = parsed.success ? parsed.data : { limit: 20 };
  const [results, cities] = await Promise.all([loadPublicNews(query), loadCityList()]);
  const archive = newsArchivePath(locale);
  return (
    <NewsFrame locale={locale}>
      <div className={`ss-page ${styles.archive}`}>
        <div className={styles.intro}>
          <PageHeader title={t.title} lead={t.description} />
        </div>
        <form className={styles.filters} action={archive}>
          <label className="ss-label">
            {t.province}
            <select className="ss-control" name="province" defaultValue={query.province ?? ''}>
              <option value="">{t.allProvinces}</option>
              {[...cities]
                .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
                .map((city) => (
                  <option key={city.slug} value={city.slug}>
                    {city.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="ss-label">
            {t.category}
            <select className="ss-control" name="category" defaultValue={query.category ?? ''}>
              <option value="">{t.allCategories}</option>
              {editorialCategories.map((category) => (
                <option key={category} value={category}>
                  {editorialCategoryNames[locale][category]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="ss-button ss-button--secondary">
            {t.filter}
          </button>
        </form>
        {results ? (
          results.entries.length ? (
            <NewsCards items={results.entries} locale={locale} featured={!query.before} />
          ) : (
            <p className={styles.empty}>{t.empty}</p>
          )
        ) : (
          <p className={styles.empty} role="status">
            {t.unavailable}
          </p>
        )}
        {results?.next ? (
          <p>
            <Link
              rel="next"
              className="ss-button ss-button--secondary"
              href={newsArchivePath(locale, {
                province: query.province,
                category: query.category,
                ...results.next,
              })}
            >
              {t.next}
            </Link>
          </p>
        ) : null}
      </div>
    </NewsFrame>
  );
}
