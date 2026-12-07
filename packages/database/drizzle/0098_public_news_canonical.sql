ALTER TABLE local_news
  ADD COLUMN public_slug text UNIQUE,
  ADD COLUMN public_published_at timestamptz;
--> statement-breakpoint
CREATE FUNCTION local_news_public_slug(headline text, public_id uuid)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT coalesce(nullif(rtrim(left(trim(both '-' from regexp_replace(
    lower(regexp_replace(normalize(translate(headline, 'çÇğĞıIİöÖşŞüÜ', 'cCgGiiiOoSsUu'), NFD),
      U&'[\0300-\036f]', '', 'g')), '[^a-z0-9]+', '-', 'g')), 125), '-'), ''), 'haber')
    || '-' || public_id::text
$$;
--> statement-breakpoint
UPDATE local_news AS n
SET public_slug = local_news_public_slug(r.title, n.public_id),
    public_published_at = coalesce(p.published_at, n.created_at)
FROM local_news_revisions AS r, posts AS p
WHERE r.news_id = n.id AND r.revision = n.published_revision AND r.public_archive
  AND p.id = n.post_id;
--> statement-breakpoint
CREATE VIEW public_news_publications AS
SELECT n.public_id, coalesce(n.public_slug, n.public_id::text) AS slug, n.post_id,
       n.author_user_id AS publisher_user_id, n.province_id,
       date_trunc('milliseconds', coalesce(n.public_published_at, post.published_at, n.created_at)) AS published_at,
       coalesce(post.edited_at, post.published_at, n.created_at) AS updated_at,
       'community'::text AS origin
FROM local_news n
JOIN local_news_revisions r ON r.news_id = n.id AND r.revision = n.published_revision
JOIN local_news_revisions latest ON latest.news_id = n.id AND latest.revision = n.current_revision
JOIN posts post ON post.id = n.post_id
JOIN users author ON author.id = n.author_user_id AND author.status = 'active'
WHERE r.public_archive AND latest.public_archive AND n.status <> 'removed' AND post.status = 'published'
UNION ALL
SELECT e.public_id, e.slug, e.post_id, post.author_user_id, e.province_id,
       date_trunc('milliseconds', e.published_at), e.updated_at, 'editorial'::text
FROM editorial_news e
LEFT JOIN posts post ON post.id = e.post_id
WHERE e.status = 'published' AND e.published_at IS NOT NULL
  AND (e.post_id IS NULL OR post.status = 'published');
