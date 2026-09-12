import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import {
  CHAT_COOLDOWN_SECONDS as CONTRACT_CHAT_COOLDOWN_SECONDS,
  type ChatBlockedTerm,
  type CreateChatBlockedTerm,
  type UpdateChatBlockedTerm,
} from '@sosyospark/contracts';

const CHAT_COOLDOWN_SECONDS = CONTRACT_CHAT_COOLDOWN_SECONDS ?? 5;
import type { DatabaseClient } from '@sosyospark/database';
import type { ViewerScope } from '../locations/viewer-scope.js';
import { DATABASE_CLIENT } from '../tokens.js';
import {
  chatCooldown,
  chatLinkNotAllowed,
  chatPhoneNotAllowed,
  chatProfanityNotAllowed,
} from './chat-safety.errors.js';
import { inspectChatMessage, normalizeBlockedTerm } from './chat-safety.policy.js';

type TermRow = {
  public_id: string;
  locale: string;
  term: string;
  normalized_term: string;
  active: boolean;
  created_at: Date | string;
  updated_at: Date | string;
};

const TERM_CACHE_MS = 30_000;

@Injectable()
export class ChatSafetyService {
  private termCache: { at: number; terms: string[] } | null = null;

  constructor(@Inject(DATABASE_CLIENT) private readonly database: DatabaseClient) {}

  async assertSendable(userId: string, body: string): Promise<void> {
    const terms = await this.activeTerms();
    const violation = inspectChatMessage(body, terms);
    if (violation) {
      await this.recordMetric(violation.code);
      if (violation.code === 'CHAT_LINK_NOT_ALLOWED') throw chatLinkNotAllowed();
      if (violation.code === 'CHAT_PHONE_NOT_ALLOWED') throw chatPhoneNotAllowed();
      throw chatProfanityNotAllowed();
    }
    await this.consumeCooldown(userId);
  }

  async consumeCooldown(userId: string): Promise<void> {
    const retryAfterSeconds = await this.database.sql.begin(async (sql) => {
      const current = (
        await sql<{ retry_after: string }[]>`
          select greatest(
            0,
            ceil(extract(epoch from (
              last_sent_at + (${CHAT_COOLDOWN_SECONDS} * interval '1 second') - now()
            )))
          )::int::text as retry_after
          from chat_send_cooldowns
          where user_id = ${userId}
          for update
        `
      )[0];

      const wait = Math.max(0, Number(current?.retry_after ?? 0));
      if (wait > 0) return wait;

      if (current) {
        await sql`
          update chat_send_cooldowns
          set last_sent_at = now(), updated_at = now()
          where user_id = ${userId}
        `;
        return 0;
      }

      try {
        await sql`
          insert into chat_send_cooldowns (user_id, last_sent_at, updated_at)
          values (${userId}, now(), now())
        `;
        return 0;
      } catch (error) {
        if (isUniqueViolation(error)) return CHAT_COOLDOWN_SECONDS;
        throw error;
      }
    });

    if (retryAfterSeconds > 0) {
      await this.recordMetric('CHAT_COOLDOWN');
      throw chatCooldown(retryAfterSeconds);
    }
  }

  async listTerms(scope: ViewerScope): Promise<{ terms: ChatBlockedTerm[] }> {
    this.assertAdmin(scope);
    const rows = await this.database.sql<TermRow[]>`
      select public_id, locale, term, normalized_term, active, created_at, updated_at
      from chat_blocked_terms
      order by locale, term
    `;
    return { terms: rows.map(toTerm) };
  }

  async createTerm(
    scope: ViewerScope,
    input: CreateChatBlockedTerm,
  ): Promise<{ term: ChatBlockedTerm }> {
    this.assertAdmin(scope);
    const normalized = normalizeBlockedTerm(input.term);
    if (normalized.length < 2) {
      throw new HttpException(
        { code: 'CHAT_TERM_INVALID', message: 'Term is too short after normalization' },
        HttpStatus.BAD_REQUEST,
      );
    }
    let row: TermRow | undefined;
    try {
      row = (
        await this.database.sql<TermRow[]>`
          insert into chat_blocked_terms (locale, term, normalized_term, active)
          values (${input.locale}, ${input.term.trim()}, ${normalized}, ${input.active ?? true})
          returning public_id, locale, term, normalized_term, active, created_at, updated_at
        `
      )[0];
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpException(
          { code: 'CHAT_TERM_DUPLICATE', message: 'Term already exists' },
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
    if (!row) {
      throw new HttpException(
        { code: 'CHAT_TERM_DUPLICATE', message: 'Term already exists' },
        HttpStatus.CONFLICT,
      );
    }
    this.termCache = null;
    return { term: toTerm(row) };
  }

  async updateTerm(
    scope: ViewerScope,
    publicId: string,
    input: UpdateChatBlockedTerm,
  ): Promise<{ term: ChatBlockedTerm }> {
    this.assertAdmin(scope);
    const current = (
      await this.database.sql<TermRow[]>`
        select public_id, locale, term, normalized_term, active, created_at, updated_at
        from chat_blocked_terms
        where public_id = ${publicId}
        limit 1
      `
    )[0];
    if (!current) {
      throw new HttpException(
        { code: 'CHAT_TERM_NOT_FOUND', message: 'Not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    const nextTerm = input.term?.trim() ?? current.term;
    const nextLocale = input.locale ?? current.locale;
    const nextActive = input.active ?? current.active;
    const normalized = normalizeBlockedTerm(nextTerm);
    let row: TermRow | undefined;
    try {
      row = (
        await this.database.sql<TermRow[]>`
          update chat_blocked_terms
          set term = ${nextTerm},
              locale = ${nextLocale},
              normalized_term = ${normalized},
              active = ${nextActive},
              updated_at = now()
          where public_id = ${publicId}
          returning public_id, locale, term, normalized_term, active, created_at, updated_at
        `
      )[0];
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new HttpException(
          { code: 'CHAT_TERM_DUPLICATE', message: 'Term already exists' },
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
    if (!row) {
      throw new HttpException(
        { code: 'CHAT_TERM_NOT_FOUND', message: 'Not found' },
        HttpStatus.NOT_FOUND,
      );
    }
    this.termCache = null;
    return { term: toTerm(row) };
  }

  private async activeTerms(): Promise<string[]> {
    const now = Date.now();
    if (this.termCache && now - this.termCache.at < TERM_CACHE_MS) return this.termCache.terms;
    const rows = await this.database.sql<{ normalized_term: string }[]>`
      select normalized_term
      from chat_blocked_terms
      where active = true
    `;
    const terms = rows.map((row) => row.normalized_term);
    this.termCache = { at: now, terms };
    return terms;
  }

  private async recordMetric(code: string): Promise<void> {
    await this.database.sql`
      insert into chat_safety_metrics (day, code, hits)
      values (current_date, ${code}, 1)
      on conflict (day, code) do update set hits = chat_safety_metrics.hits + 1
    `.catch(() => undefined);
  }

  private assertAdmin(scope: ViewerScope) {
    if (scope.platformRole === 'standard_user') {
      throw new HttpException({ code: 'FORBIDDEN', message: 'Forbidden' }, HttpStatus.FORBIDDEN);
    }
  }
}

function toTerm(row: TermRow): ChatBlockedTerm {
  return {
    publicId: row.public_id,
    locale: row.locale,
    term: row.term,
    active: row.active,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code: string }).code === '23505',
  );
}
