import { createHash } from 'node:crypto';

/**
 * A weak entity tag derived from the response body itself.
 *
 * The sitemap is regenerated on every request (`force-dynamic`), so an ETag is
 * the only way to tell a crawler "nothing changed" without re-sending a
 * multi-hundred-kilobyte document. It is deliberately weak: the bytes are
 * compared after hashing, not the representation metadata, and the tag is
 * prefixed `W/` accordingly.
 */
export function weakEtag(body: string): string {
  const digest = createHash('sha256').update(body, 'utf8').digest('base64url');
  return `W/"${digest}"`;
}

/**
 * Whether an `If-None-Match` request header is satisfied by `etag`.
 *
 * Implements the weak comparison of RFC 9110 §13.1.2: the `W/` prefix is
 * ignored on both sides, several comma-separated tags are allowed, and `*`
 * matches any existing representation.
 */
export function ifNoneMatchSatisfied(header: string | null, etag: string): boolean {
  if (!header) return false;

  const strip = (value: string) => value.trim().replace(/^W\//, '');
  const target = strip(etag);

  return header
    .split(',')
    .map((candidate) => candidate.trim())
    .some((candidate) => candidate === '*' || strip(candidate) === target);
}
