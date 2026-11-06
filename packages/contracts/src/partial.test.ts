import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { partialObject } from './partial.js';

/**
 * zod 4 geçişinde `.partial()` semantiği değişti: varsayılan değerler artık
 * korunuyor. Bu, PATCH şemalarında gönderilmeyen alanların varsayılana
 * sıfırlanmasına yol açıyordu. Bu testler zod 3 davranışını kilitler.
 */
describe('partialObject', () => {
  const base = z.object({
    paymentWindowHours: z.number().int().positive().default(24),
    requiredAmenitySlugs: z.array(z.string()).default([]),
    requiredFacilities: z.record(z.string(), z.unknown()).default({}),
    notes: z.string().optional(),
    minimumCapacity: z.number().int().positive(),
  });

  it('does not inject defaults for fields absent from the input', () => {
    const result = partialObject(base).strict().parse({ minimumCapacity: 10 });
    expect(result).toEqual({ minimumCapacity: 10 });
    expect('paymentWindowHours' in result).toBe(false);
    expect('requiredFacilities' in result).toBe(false);
    expect('requiredAmenitySlugs' in result).toBe(false);
  });

  it('returns an empty object for an empty input', () => {
    expect(partialObject(base).strict().parse({})).toEqual({});
  });

  it('still validates a field that is actually provided', () => {
    expect(() => partialObject(base).strict().parse({ paymentWindowHours: -1 })).toThrow();
    expect(partialObject(base).strict().parse({ paymentWindowHours: 48 })).toEqual({
      paymentWindowHours: 48,
    });
  });

  it('keeps non-default fields optional', () => {
    expect(partialObject(base).strict().parse({ notes: 'selam' })).toEqual({ notes: 'selam' });
  });

  it('does not strip the default from a field used by a later superRefine', () => {
    const shaped = z
      .object({ startsAt: z.string(), hostingMode: z.string().default('direct') })
      .extend({ startsAt: z.string().datetime() });

    const schema = partialObject(shaped)
      .strict()
      .superRefine((value, ctx) => {
        if (value.startsAt === 'gecersiz') {
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['startsAt'], message: 'BAD' });
        }
      });

    expect(schema.parse({})).toEqual({});
    expect(schema.safeParse({ startsAt: 'gecersiz' }).success).toBe(false);
  });
});
