import { apiErrorResponseSchema, CHAT_COOLDOWN_SECONDS } from '@sosyospark/contracts';
import type { Locale } from '../locale';

export class ChatApiError extends Error {
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(code: string, retryAfterSeconds?: number) {
    super(code);
    this.name = 'ChatApiError';
    this.code = code;
    if (retryAfterSeconds !== undefined) this.retryAfterSeconds = retryAfterSeconds;
  }
}

export async function throwChatApiError(response: Response): Promise<never> {
  const json: unknown = await response.json().catch(() => null);
  const parsed = apiErrorResponseSchema.safeParse(json);
  const retry = parsed.success ? numberDetail(parsed.data.details, 'retryAfterSeconds') : undefined;
  throw new ChatApiError(parsed.success ? parsed.data.code : 'CHAT_REQUEST_FAILED', retry);
}

export function chatSafetyMessage(
  locale: Locale,
  code: string,
  retryAfterSeconds?: number,
): string {
  const messages = COPY[locale];
  if (code === 'CHAT_LINK_NOT_ALLOWED') return messages.link;
  if (code === 'CHAT_PHONE_NOT_ALLOWED') return messages.phone;
  if (code === 'CHAT_PROFANITY_NOT_ALLOWED') return messages.profanity;
  if (code === 'CHAT_COOLDOWN') {
    return messages.cooldown(retryAfterSeconds ?? CHAT_COOLDOWN_SECONDS);
  }
  return messages.generic;
}

export const CHAT_RULES = {
  tr: {
    title: 'Sohbet Kuralları',
    items: [
      'Link paylaşımı yasaktır',
      'Telefon numarası paylaşımı yasaktır',
      'Küfür/hakaret yasaktır',
      'Mesajlar arasında 5 saniye bekleme süresi vardır',
    ],
  },
  en: {
    title: 'Chat rules',
    items: [
      'Sharing links is not allowed',
      'Sharing phone numbers is not allowed',
      'Profanity and insults are not allowed',
      'There is a 5 second wait between messages',
    ],
  },
  de: {
    title: 'Chat-Regeln',
    items: [
      'Links teilen ist verboten',
      'Telefonnummern teilen ist verboten',
      'Beleidigungen sind verboten',
      'Zwischen Nachrichten gelten 5 Sekunden Wartezeit',
    ],
  },
} as const;

const COPY = {
  tr: {
    link: 'Mesajlarda bağlantı paylaşmak yasaktır.',
    phone: 'Mesajlarda telefon numarası paylaşmak yasaktır.',
    profanity: 'Bu mesaj topluluk kurallarına uygun olmayan ifadeler içeriyor.',
    cooldown: (seconds: number) => `Yeni mesaj göndermek için ${seconds} saniye beklemelisin.`,
    generic: 'Mesaj gönderilemedi.',
  },
  en: {
    link: 'Sharing links in messages is not allowed.',
    phone: 'Sharing phone numbers in messages is not allowed.',
    profanity: 'This message contains language that is not allowed.',
    cooldown: (seconds: number) => `Wait ${seconds} seconds before sending another message.`,
    generic: 'The message could not be sent.',
  },
  de: {
    link: 'Links in Nachrichten sind nicht erlaubt.',
    phone: 'Telefonnummern in Nachrichten sind nicht erlaubt.',
    profanity: 'Diese Nachricht enthält unzulässige Ausdrücke.',
    cooldown: (seconds: number) =>
      `Warte ${seconds} Sekunden, bevor du eine neue Nachricht sendest.`,
    generic: 'Die Nachricht konnte nicht gesendet werden.',
  },
} as const;

function numberDetail(
  details: Record<string, unknown> | undefined,
  key: string,
): number | undefined {
  const value = details?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export { CHAT_COOLDOWN_SECONDS };

let clientCooldownUntil = 0;
const cooldownListeners = new Set<() => void>();

function notifyChatCooldown() {
  for (const listener of cooldownListeners) listener();
}

export function startClientChatCooldown(seconds: number) {
  const wait = Number.isFinite(seconds) && seconds > 0 ? seconds : CHAT_COOLDOWN_SECONDS;
  clientCooldownUntil = Date.now() + wait * 1000;
  notifyChatCooldown();
}

export function resetClientChatCooldown() {
  clientCooldownUntil = 0;
  notifyChatCooldown();
}

export function clientChatCooldownRemaining(): number {
  return Math.max(0, Math.ceil((clientCooldownUntil - Date.now()) / 1000));
}

export function subscribeChatCooldown(listener: () => void): () => void {
  cooldownListeners.add(listener);
  return () => {
    cooldownListeners.delete(listener);
  };
}
