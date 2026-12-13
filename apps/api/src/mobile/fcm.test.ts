import { generateKeyPairSync, verify } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { FcmSender, PushFailure } from './fcm.js';

const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
const credentials = JSON.stringify({
  type: 'service_account',
  project_id: 'sosyospark-mobile',
  client_email: 'sender@sosyospark-mobile.iam.gserviceaccount.com',
  private_key: keys.privateKey.export({ type: 'pkcs8', format: 'pem' }),
});
const message = {
  token: 'device-token',
  title: 'SosyoSpark',
  body: 'Yeni bir bildirimin var.',
  data: { kind: 'notification', notificationId: 'n1' },
};

describe('FCM HTTP v1 transport', () => {
  it('signs the messaging-only assertion, fixes the Google endpoint, and reuses OAuth tokens', async () => {
    const transport = vi.fn(async (url: string, init: RequestInit) => {
      if (url === 'https://oauth2.googleapis.com/token') {
        const jwt = new URLSearchParams(String(init.body)).get('assertion')!;
        const [header, payload, signature] = jwt.split('.');
        expect(
          verify(
            'RSA-SHA256',
            Buffer.from(`${header}.${payload}`),
            keys.publicKey,
            Buffer.from(signature!, 'base64url'),
          ),
        ).toBe(true);
        expect(JSON.parse(Buffer.from(payload!, 'base64url').toString()).scope).toBe(
          'https://www.googleapis.com/auth/firebase.messaging',
        );
        return Response.json({ access_token: 'access-token', expires_in: 3600 });
      }
      expect(url).toBe('https://fcm.googleapis.com/v1/projects/sosyospark-mobile/messages:send');
      expect(init.redirect).toBe('error');
      const body = JSON.parse(String(init.body));
      expect(body.message.android.notification.channel_id).toBe('activity');
      expect(body.message.android.notification.sound).toBe('default');
      return Response.json({ name: 'sent-message' });
    });
    const sender = new FcmSender(
      'sosyospark-mobile',
      '/private/key.json',
      transport as unknown as typeof fetch,
      async () => credentials,
    );
    await Promise.all([sender.send(message), sender.send(message)]);
    expect(transport.mock.calls.filter(([url]) => url.includes('oauth2'))).toHaveLength(1);
  });
  it('does not send when credentials belong to another project', async () => {
    const transport = vi.fn();
    const sender = new FcmSender(
      'another-project',
      '/private/key.json',
      transport,
      async () => credentials,
    );
    await expect(sender.send(message)).rejects.toMatchObject({ code: 'FCM_AUTH_UNAVAILABLE' });
    expect(transport).not.toHaveBeenCalled();
  });
  it.each([
    [429, true, false],
    [400, false, false],
    [404, false, true],
  ])(
    'classifies HTTP %s without leaking remote details',
    async (status, retryable, unregistered) => {
      const transport = vi.fn(async (url: string) =>
        url.includes('oauth2')
          ? Response.json({ access_token: 'access-token', expires_in: 3600 })
          : Response.json(
              {
                error: {
                  message: 'PRIVATE_REMOTE_BODY',
                  details: unregistered ? [{ errorCode: 'UNREGISTERED' }] : [],
                },
              },
              { status },
            ),
      );
      const sender = new FcmSender(
        'sosyospark-mobile',
        '/private/key.json',
        transport as typeof fetch,
        async () => credentials,
      );
      try {
        await sender.send(message);
        expect.fail('must reject');
      } catch (error) {
        expect(error).toBeInstanceOf(PushFailure);
        expect(error).toMatchObject({ retryable, unregistered });
        expect(String(error)).not.toContain('PRIVATE_REMOTE_BODY');
      }
    },
  );
});
