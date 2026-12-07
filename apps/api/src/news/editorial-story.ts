import { createHash } from 'node:crypto';
import { slugifyLocationName } from '@sosyospark/database';
import { publicationTime, type EditorialSource } from './editorial-source.js';

export type EditorialStorySignature = {
  headline: string[];
  terms: string[];
  numbers: string[];
};

const ignored = new Set([
  'ama',
  'bir',
  'bu',
  'daha',
  'da',
  'de',
  'dedi',
  'diye',
  'en',
  'gibi',
  'haberi',
  'icin',
  'ile',
  'ilgili',
  'ise',
  'kadar',
  'nedeniyle',
  'onda',
  'olarak',
  'olan',
  'oldu',
  'son',
  'sonra',
  'tarafindan',
  'tum',
  'uzere',
  've',
  'veya',
  'yeni',
]);

function words(value: string) {
  return slugifyLocationName(value).split('-');
}

function terms(tokens: string[]) {
  return [
    ...new Set(
      tokens.flatMap((word) => {
        if (word.length < 3 || ignored.has(word) || /^\d+$/.test(word)) return [];
        const stem = word.replace(
          /(?<=.{3})(?:lardan|lerden|larini|lerini|lari|leri|lar|ler|dan|den|tan|ten|nin|nun|in|un|i|u)$/,
          '',
        );
        return [stem.slice(0, 5)];
      }),
    ),
  ].sort();
}

export function editorialStorySignature(title: string, content: string): EditorialStorySignature {
  const headline = words(title);
  return {
    headline: terms(headline),
    terms: terms(words(content)),
    numbers: [...new Set(headline.filter((word) => /^\d+$/.test(word)))],
  };
}

export function editorialStory(source: EditorialSource, publishedAt?: Date) {
  const sourceTime = publishedAt?.getTime() ?? publicationTime(source.publishedAt);
  const now = Date.now();
  const date = sourceTime !== undefined && sourceTime <= now ? new Date(sourceTime) : null;
  // Paragraphs repeated in a page's lead and body should have the same fingerprint.
  const content = [
    ...new Set(source.content.split('\n').map(slugifyLocationName).filter(Boolean)),
  ].join('-');
  return {
    url: source.url,
    date,
    reference: date ?? new Date(now),
    signature: editorialStorySignature(source.title, source.content),
    bodyHash: createHash('sha256').update(content).digest('hex'),
  };
}

export type EditorialStory = ReturnType<typeof editorialStory>;

function overlap(left: string[], right: string[]) {
  const rightTerms = new Set(right);
  const common = left.filter((term) => rightTerms.has(term)).length;
  return { common, ratio: (2 * common) / Math.max(1, left.length + right.length) };
}

export function matchesEditorialStory(
  incoming: EditorialStorySignature,
  existing: EditorialStorySignature,
  acrossProvinces = false,
) {
  const headline = overlap(incoming.headline, existing.headline);
  const content = overlap(incoming.terms, existing.terms);
  const numbers = overlap(incoming.numbers, existing.numbers);
  if (incoming.numbers.length && existing.numbers.length && !numbers.common) return false;
  if (acrossProvinces && headline.ratio !== 1) return false;
  return (
    (headline.common >= 4 &&
      headline.ratio >= 0.72 &&
      content.common >= 7 &&
      content.ratio >= (numbers.common ? 0.18 : 0.32)) ||
    (headline.common >= 2 && content.common >= 14 && content.ratio >= 0.62)
  );
}
