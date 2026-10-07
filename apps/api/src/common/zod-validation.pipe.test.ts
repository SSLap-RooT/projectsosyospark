import { BadRequestException } from '@nestjs/common';
import { loginRequestSchema, registerRequestSchema } from '@sosyospark/contracts';
import { describe, expect, it } from 'vitest';
import { ZodValidationPipe } from './zod-validation.pipe.js';

describe('ZodValidationPipe', () => {
  it('identifies an invalid email without exposing validator text', () => {
    try {
      new ZodValidationPipe(loginRequestSchema).transform({
        email: 'invalid',
        password: 'Password123',
      });
      expect.fail('Invalid email must be rejected');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getResponse()).toMatchObject({
        fieldErrors: { email: ['EMAIL_INVALID'] },
      });
    }
  });
  it('returns safe fieldErrors with machine codes', () => {
    const pipe = new ZodValidationPipe(registerRequestSchema);

    expect(() =>
      pipe.transform({
        email: 'ada@example.com',
        password: 'Short123',
        username: 'ada_lovelace',
        firstName: 'Ada',
        lastName: 'Lovelace',
        birthDate: '1990-12-10',
        hideLastName: false,
        termsAccepted: true,
        privacyAccepted: true,
      }),
    ).toThrow(BadRequestException);

    try {
      pipe.transform({
        email: 'ada@example.com',
        password: 'Short123',
        username: 'ada_lovelace',
        firstName: 'Ada',
        lastName: 'Lovelace',
        birthDate: '1990-12-10',
        hideLastName: false,
        termsAccepted: true,
        privacyAccepted: true,
      });
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      const response = (error as BadRequestException).getResponse();
      expect(response).toMatchObject({
        code: 'VALIDATION_FAILED',
        message: 'Validation failed',
        fieldErrors: {
          password: ['PASSWORD_TOO_SHORT'],
        },
      });
    }
  });
});
