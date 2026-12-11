import { randomBytes } from 'node:crypto';

export function mobileCaptchaPage(siteKey: string, state: string) {
  if (!/^[A-Za-z0-9_-]{3,200}$/.test(siteKey) || !/^[a-f0-9-]{36}$/i.test(state))
    throw new Error('Invalid mobile captcha configuration');
  const nonce = randomBytes(24).toString('base64');
  const config = JSON.stringify({ siteKey, state }).replace(/</g, '\\u003c');
  const html = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SosyoSpark doğrulama</title><style>body{font:16px system-ui;margin:24px;color:#233247}#captcha{margin-top:24px}</style><h1>Güvenlik doğrulaması</h1><p>Doğrulama tamamlanınca SosyoSpark uygulamasına döneceksin.</p><div id="captcha"></div><p id="status" role="status"></p><script nonce="${nonce}">const config=${config};window.onTurnstileReady=function(){turnstile.render('#captcha',{sitekey:config.siteKey,action:'register',callback:function(token){const query=new URLSearchParams({state:config.state,token:token});location.replace('sosyospark://captcha?'+query.toString());},'expired-callback':function(){document.getElementById('status').textContent='Doğrulama süresi doldu. Uygulamaya dönüp tekrar dene.';},'error-callback':function(){document.getElementById('status').textContent='Doğrulama tamamlanamadı. Uygulamaya dönüp tekrar dene.';}});};</script><script nonce="${nonce}" src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileReady&amp;render=explicit" async defer></script></html>`;
  return {
    html,
    csp: `default-src 'none'; script-src 'nonce-${nonce}' https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; connect-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'`,
  };
}
