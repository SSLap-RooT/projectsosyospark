import { describe, expect, it } from 'vitest';
import { getMessages } from '../locale';
import { mapAuthError, mapAuthFieldError } from './auth-errors';

describe('auth error mapping', () => {
  it('never returns a raw backend code to the user', () => {
    const tr = getMessages('tr').auth;
    expect(mapAuthFieldError('UNDERAGE', tr)).toBe(tr.errorUnderage);
    expect(mapAuthFieldError('UNDERAGE', tr)).not.toBe('UNDERAGE');
    expect(mapAuthFieldError('USERNAME_RESERVED', tr)).toBe(tr.errorUsernameReserved);
    expect(mapAuthFieldError('SOME_UNKNOWN_CODE', tr)).toBe(tr.errorGeneric);
    expect(mapAuthError('UNDERAGE', tr)).toBe(tr.errorUnderage);
    expect(mapAuthError('USERNAME_RESERVED', tr)).toBe(tr.errorUsernameReserved);
    expect(mapAuthError('WEIRD_CODE', tr)).toBe(tr.errorGeneric);
  });
});
