import { describe, expect, it } from 'vitest';
import { mobileCaptchaPage } from './captcha-page.js';

describe('native registration captcha page', () => {
  it('uses registration action, a fixed app callback, and a per-response CSP nonce', () => {
    const state = 'e001b61f-190a-4621-b981-7962b3b04000';
    const first = mobileCaptchaPage('public-site-key', state);
    const second = mobileCaptchaPage('public-site-key', state);
    expect(first.html).toContain("action:'register'");
    expect(first.html).toContain("'sosyospark://captcha?'");
    expect(first.html).toContain(state);
    expect(first.csp).toContain("frame-ancestors 'none'");
    const nonce = /'nonce-([^']+)'/.exec(first.csp)?.[1];
    expect(nonce).toBeTruthy();
    expect(first.html).toContain(`nonce="${nonce}"`);
    expect(second.csp).not.toEqual(first.csp);
  });
  it('rejects HTML and script injection in public configuration or state', () => {
    expect(() => mobileCaptchaPage('</script>', 'e001b61f-190a-4621-b981-7962b3b04000')).toThrow();
    expect(() => mobileCaptchaPage('public-site-key', '";alert(1)//')).toThrow();
  });
});
