import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatDateTime } from '../../../components/format';
import { PageHeader, Panel, PanelBody } from '../../../components/ui';
import { editorialCategoryNames } from '../../../features/news/editorial-copy';
import { NewsFrame } from '../../../features/news/news-archive-route';
import { newsArchivePath, publicNewsCopy } from '../../../features/news/public-news';
import { loadNewsArticle } from '../../../features/news/public-news-fetch';
import styles from '../../../features/news/public-news.module.css';
import { siteOrigin } from '../../../features/public/site-origin';
import { JsonLd } from '../../../features/seo/json-ld';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await loadNewsArticle((await params).slug);
  if (!article) return { robots: { index: false, follow: false } };
  const url = `${await siteOrigin()}/haberler/${article.slug}`;
  const description = article.summary || article.title;
  return {
    title: article.title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      title: article.title,
      description,
      url,
      siteName: 'SosyoSpark',
      locale: 'tr_TR',
      publishedTime: article.publishedAt,
      modifiedTime: article.updatedAt,
      ...(article.imageUrl ? { images: [article.imageUrl] } : {}),
    },
  };
}

export default async function Page({ params }: Props) {
  const article = await loadNewsArticle((await params).slug);
  if (!article) notFound();
  const t = publicNewsCopy.tr;
  const category = editorialCategoryNames.tr[article.category];
  const origin = await siteOrigin();
  const url = `${origin}/haberler/${article.slug}`;
  return (
    <NewsFrame locale="tr">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: article.title,
          description: article.summary || article.title,
          articleSection: category,
          articleBody: article.body,
          datePublished: article.publishedAt,
          dateModified: article.updatedAt,
          inLanguage: 'tr',
          mainEntityOfPage: url,
          author: { '@type': 'Organization', name: 'SosyoSpark', url: origin },
          publisher: { '@type': 'Organization', name: 'SosyoSpark', url: origin },
          ...(article.sourceUrl ? { citation: article.sourceUrl } : {}),
          ...(article.imageUrl ? { image: [`${origin}${article.imageUrl}`] } : {}),
        }}
      />
      <div className="ss-page">
        <article className={styles.article} lang="tr">
          <div className={styles.intro}>
            <PageHeader
              title={article.title}
              eyebrow={[article.provinceName, article.districtName, category]
                .filter(Boolean)
                .join(' · ')}
              back={{
                href: newsArchivePath('tr', { province: article.provinceSlug }),
                label: t.archive,
              }}
            />
          </div>
          <Panel>
            <PanelBody>
              <div className={styles.meta}>
                <p>
                  {t.published}{' '}
                  <time dateTime={article.publishedAt}>
                    {formatDateTime(article.publishedAt, 'tr')}
                  </time>
                </p>
                <p>
                  {t.updated}{' '}
                  <time dateTime={article.updatedAt}>
                    {formatDateTime(article.updatedAt, 'tr')}
                  </time>
                </p>
                <p>
                  {t.source}{' '}
                  {article.sourceUrl ? (
                    <a className="ss-link" href={article.sourceUrl} rel="noopener noreferrer">
                      {article.sourceName}
                    </a>
                  ) : (
                    article.sourceName
                  )}
                </p>
                {article.publisherUsername ? <p>@{article.publisherUsername}</p> : null}
              </div>
              {article.media.map((media) =>
                media.type === 'image' ? (
                  <figure className={styles.articleFigure} key={media.url}>
                    <img src={media.url} alt={article.imageGenerated ? '' : article.title} />
                    {article.imageGenerated ? <figcaption>{t.illustration}</figcaption> : null}
                  </figure>
                ) : (
                  <video
                    key={media.url}
                    src={media.url}
                    controls
                    playsInline
                    preload="metadata"
                    aria-label={article.title}
                  />
                ),
              )}
              <div className={styles.prose}>
                {article.sourceUrl && article.summary ? (
                  <p>
                    <strong>{article.summary}</strong>
                  </p>
                ) : null}
                {article.body
                  .split(/\n+/)
                  .filter(Boolean)
                  .map((paragraph, index) => (
                    <p key={index}>{paragraph}</p>
                  ))}
              </div>
            </PanelBody>
          </Panel>
        </article>
      </div>
    </NewsFrame>
  );
}
