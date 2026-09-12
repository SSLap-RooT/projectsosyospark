export const CHAT_COOLDOWN_SECONDS = 5;

export type ChatSafetyViolation =
  | { code: 'CHAT_LINK_NOT_ALLOWED' }
  | { code: 'CHAT_PHONE_NOT_ALLOWED' }
  | { code: 'CHAT_PROFANITY_NOT_ALLOWED' };

const ZERO_WIDTH = /[\u200B-\u200D\uFEFF\u2060]/g;
const LEET: Record<string, string> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
  '@': 'a',
  $: 's',
  '!': 'i',
};

const LINK_TLDS = new Set([
  'com',
  'net',
  'org',
  'io',
  'co',
  'me',
  'app',
  'dev',
  'xyz',
  'info',
  'biz',
  'tr',
  'tk',
  'ml',
  'ga',
  'cf',
  'gg',
  'ly',
  'to',
  'cc',
  'tv',
  'fm',
  'link',
  'page',
  'site',
  'online',
  'shop',
  'store',
  'blog',
  'cloud',
  'tech',
  'ai',
  'pro',
  'club',
  'live',
  'news',
  'edu',
  'gov',
]);

const SHORT_HOSTS = new Set(['bit.ly', 't.me', 'wa.me', 'tinyurl.com', 'discord.gg', 'goo.gl']);

export function foldTurkish(value: string): string {
  return value
    .replaceAll('ı', 'i')
    .replaceAll('İ', 'i')
    .replaceAll('ğ', 'g')
    .replaceAll('ü', 'u')
    .replaceAll('ş', 's')
    .replaceAll('ö', 'o')
    .replaceAll('ç', 'c');
}

export function normalizeForModeration(text: string): string {
  const folded = foldTurkish(text.normalize('NFKC').replace(ZERO_WIDTH, '')).toLowerCase();
  const leet = [...folded].map((char) => LEET[char] ?? char).join('');
  const stripped = leet
    .replace(/\[(?:dot|\.)\]|\((?:dot|\.)\)/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return collapseRepeats(stripped.replace(/ /g, ''));
}

export function normalizeBlockedTerm(term: string): string {
  return normalizeForModeration(term);
}

function collapseRepeats(value: string): string {
  return value.replace(/([a-z0-9])\1+/g, '$1');
}

function normalizeForLinks(text: string): string {
  return foldTurkish(text.normalize('NFKC').replace(ZERO_WIDTH, ''))
    .toLowerCase()
    .replace(/\[(?:dot|\.)\]|\((?:dot|\.)\)/gi, '.')
    .replace(/\s*\.\s*/g, '.')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeForPhones(text: string): string {
  return text
    .normalize('NFKC')
    .replace(ZERO_WIDTH, '')
    .replace(/(?<=\d)[\s.\-()]+(?=\d)/g, '')
    .replace(/(?<=\+)\s+(?=\d)/g, '');
}

export function containsProhibitedLink(text: string): boolean {
  const normalized = normalizeForLinks(text);
  if (/(?:https?:\/\/|www\.)[a-z0-9]/i.test(normalized)) return true;
  const tokens = normalized.split(/[^a-z0-9./_-]+/);
  for (const token of tokens) {
    const host = token.replace(/^\/+|\/+$/g, '').split('/')[0] ?? '';
    if (!host.includes('.')) continue;
    if (SHORT_HOSTS.has(host)) return true;
    const labels = host.split('.').filter(Boolean);
    if (labels.length < 2) continue;
    const tld = labels.at(-1) ?? '';
    const name = labels.at(-2) ?? '';
    if (!LINK_TLDS.has(tld)) continue;
    if (!/[a-z]{2,}/.test(name)) continue;
    if (/^\d+$/.test(name)) continue;
    return true;
  }
  return false;
}

export function containsProhibitedPhone(text: string): boolean {
  const normalized = normalizeForPhones(text);
  return /(?:\+90|0)?5\d{9}(?!\d)/.test(normalized);
}

export function containsBlockedTerm(text: string, terms: readonly string[]): boolean {
  if (terms.length === 0) return false;
  const haystack = normalizeForModeration(text);
  if (!haystack) return false;
  for (const raw of terms) {
    const term = normalizeBlockedTerm(raw);
    if (term.length < 2) continue;
    if (term.length <= 3) {
      const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(term)}(?:$|[^a-z0-9])`);
      if (pattern.test(haystack)) return true;
      continue;
    }
    if (haystack.includes(term)) return true;
  }
  return false;
}

export function inspectChatMessage(
  text: string,
  blockedTerms: readonly string[],
): ChatSafetyViolation | null {
  if (containsProhibitedLink(text)) return { code: 'CHAT_LINK_NOT_ALLOWED' };
  if (containsProhibitedPhone(text)) return { code: 'CHAT_PHONE_NOT_ALLOWED' };
  if (containsBlockedTerm(text, blockedTerms)) return { code: 'CHAT_PROFANITY_NOT_ALLOWED' };
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
