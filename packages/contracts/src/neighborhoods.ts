import { z } from 'zod';

export const neighborhoodCategories = [
  'alert',
  'lost',
  'outage',
  'question',
  'help',
  'lend',
  'trade',
  'notice',
  'petition',
  'meet',
  'poll',
] as const;
export type NeighborhoodCategory = (typeof neighborhoodCategories)[number];
export const neighborhoodCategory = z.enum(neighborhoodCategories);
export const neighborhoodFields = {
  alert: ['subject', 'place'],
  lost: ['status', 'item', 'place'],
  outage: ['utility', 'place', 'time'],
  question: ['topic'],
  help: ['need', 'date'],
  lend: ['mode', 'item'],
  trade: ['profession', 'mode'],
  notice: ['kind', 'date', 'place'],
  petition: ['authority', 'request'],
  meet: ['place', 'when'],
  poll: ['first', 'second', 'third'],
} as const;
export const neighborhoodOptions: Partial<
  Record<NeighborhoodCategory, Record<string, readonly string[]>>
> = {
  alert: { subject: ['light', 'trunk', 'door', 'other'] },
  lost: { status: ['lost', 'found'] },
  outage: { utility: ['water', 'power', 'gas', 'internet'] },
  question: { topic: ['traffic', 'environment', 'daily', 'other'] },
  help: { need: ['medicine', 'moving', 'shopping', 'other'] },
  lend: { mode: ['borrow', 'lend', 'give'] },
  trade: { mode: ['seek', 'recommend'] },
  notice: { kind: ['meeting', 'ceremony', 'wedding', 'other'] },
};
export const neighborhoodPostInput = z
  .object({
    category: neighborhoodCategory,
    title: z.string().trim().min(3).max(100),
    body: z.string().trim().max(1200),
    details: z.record(z.string().max(32), z.string().trim().max(120)),
  })
  .strict()
  .superRefine((p, ctx) => {
    const keys: readonly string[] = neighborhoodFields[p.category];
    const invalid = (key: string) =>
      ctx.addIssue({ code: 'custom', message: 'Invalid field', path: ['details', key] });
    if (!p.body && p.category !== 'poll')
      ctx.addIssue({ code: 'custom', message: 'Required', path: ['body'] });
    for (const k of Object.keys(p.details)) if (!keys.includes(k)) invalid(k);
    for (const k of keys) {
      const value = p.details[k];
      if (!value) {
        if (k !== 'third') invalid(k);
        continue;
      }
      const options = neighborhoodOptions[p.category]?.[k];
      if (options && !options.includes(value)) invalid(k);
      if (k === 'date' && !z.iso.date().safeParse(value).success) invalid(k);
      if (k === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) invalid(k);
      if (k === 'when' && !z.iso.datetime({ local: true, precision: -1 }).safeParse(value).success)
        invalid(k);
    }
    if (p.category === 'poll') {
      const opts = keys.map((k) => p.details[k]?.toLocaleLowerCase('tr')).filter(Boolean);
      if (opts.length !== new Set(opts).size) invalid('second');
    }
  });
export type NeighborhoodDraft = z.infer<typeof neighborhoodPostInput>;
export interface NeighborhoodPlace {
  id: number;
  name: string;
  town: string;
}
export interface NeighborhoodState {
  current: NeighborhoodPlace | null;
  district: string;
  eligible: boolean;
  pending: string | null;
  lastDecision: string | null;
}
export interface NeighborhoodAuthor {
  name: string;
  username: string;
}
export interface NeighborhoodPost extends NeighborhoodDraft, NeighborhoodAuthor {
  id: string;
  created: string;
  replies: number;
  counts: number[];
  choice: number | null;
}
export interface NeighborhoodReply extends NeighborhoodAuthor {
  id: string;
  body: string;
  created: string;
}
export interface NeighborhoodRequest {
  id: string;
  username: string;
  previous: string;
  requested: string;
  district: string;
  reason: string;
}
export const weeklyQuestionInput = z.object({
  districtId: z.uuid(),
  question: z.string().trim().min(5).max(240),
  options: z
    .array(z.string().trim().min(1).max(160))
    .min(2)
    .max(6)
    .refine((a) => new Set(a.map((x) => x.toLocaleLowerCase('tr'))).size === a.length),
});
export interface WeeklyQuestion {
  id: string;
  districtId: string;
  district: string;
  provinceSlug: string;
  districtSlug: string;
  question: string;
  options: { id: string; body: string; votes: number }[];
  totalVotes: number;
  viewerOptionId: string | null;
  active: boolean;
  closedAt: string | null;
}
export const weeklyQuestionEditInput = weeklyQuestionInput.omit({ districtId: true }).extend({
  resetVotes: z.boolean().default(false),
});
