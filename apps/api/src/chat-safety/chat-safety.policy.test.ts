import { describe, expect, it } from 'vitest';
import {
  containsBlockedTerm,
  containsProhibitedLink,
  containsProhibitedPhone,
  inspectChatMessage,
  normalizeForModeration,
} from './chat-safety.policy.js';

const TERMS = ['siktir', 'orospu', 'amk'];

describe('chat safety policy', () => {
  it('allows a normal message', () => {
    expect(inspectChatMessage('Akşam etkinliğe kim geliyor?', TERMS)).toBeNull();
  });

  it('rejects http, https, www, and protocol-less domains', () => {
    expect(containsProhibitedLink('https://example.com')).toBe(true);
    expect(containsProhibitedLink('http://example.com')).toBe(true);
    expect(containsProhibitedLink('www.example.com')).toBe(true);
    expect(containsProhibitedLink('example.com')).toBe(true);
    expect(containsProhibitedLink('example.com/test')).toBe(true);
    expect(containsProhibitedLink('bit.ly/abc')).toBe(true);
    expect(containsProhibitedLink('t.me/sosyo')).toBe(true);
    expect(containsProhibitedLink('discord.gg/room')).toBe(true);
  });

  it('rejects spaced and bracketed domain bypasses', () => {
    expect(containsProhibitedLink('example . com')).toBe(true);
    expect(containsProhibitedLink('example[.]com')).toBe(true);
  });

  it('does not treat ordinary sentences as links', () => {
    expect(containsProhibitedLink("Saat 8'de geliyorum")).toBe(false);
    expect(containsProhibitedLink('Dr. Mehmet yarın gelir')).toBe(false);
    expect(containsProhibitedLink('v.b. sonra konuşuruz')).toBe(false);
  });

  it('rejects common phone number shapes', () => {
    expect(containsProhibitedPhone('0555 123 45 67')).toBe(true);
    expect(containsProhibitedPhone('05551234567')).toBe(true);
    expect(containsProhibitedPhone('+90 555 123 45 67')).toBe(true);
    expect(containsProhibitedPhone('+905551234567')).toBe(true);
    expect(containsProhibitedPhone('(555) 123 45 67')).toBe(true);
    expect(containsProhibitedPhone('555-123-45-67')).toBe(true);
  });

  it('allows ordinary numbers', () => {
    expect(containsProhibitedPhone("Saat 8'de")).toBe(false);
    expect(containsProhibitedPhone('5 kişi geliyoruz')).toBe(false);
    expect(containsProhibitedPhone('10 Ağustos')).toBe(false);
    expect(containsProhibitedPhone('#25')).toBe(false);
  });

  it('rejects profanity and supported obfuscation', () => {
    expect(containsBlockedTerm('siktir git', TERMS)).toBe(true);
    expect(containsBlockedTerm('SİKTİR', TERMS)).toBe(true);
    expect(containsBlockedTerm('s.i.k.t.i.r', TERMS)).toBe(true);
    expect(containsBlockedTerm('s i k t i r', TERMS)).toBe(true);
    expect(containsBlockedTerm('siiiktir', TERMS)).toBe(true);
    expect(containsBlockedTerm('s1kt1r', TERMS)).toBe(true);
    expect(containsBlockedTerm('sıktir', TERMS)).toBe(true);
    expect(containsBlockedTerm('amk', TERMS)).toBe(true);
  });

  it('does not flag innocent wording as profanity', () => {
    expect(containsBlockedTerm('Akşam yemeğe geldik', TERMS)).toBe(false);
    expect(normalizeForModeration('SİKTİR')).toBe('siktir');
  });
});
