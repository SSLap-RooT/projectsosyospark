import { createSign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';

const credentialsSchema = z.object({
  type: z.literal('service_account'),
  project_id: z.string(),
  client_email: z.string().email(),
  private_key: z.string().min(100),
});

export class PushFailure extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly unregistered = false,
  ) {
    super(code); // Never attach remote bodies, tokens, JWTs or private credentials to errors.
  }
}

export type PushMessage = {
  token: string;
  title: string;
  body: string;
  data: Record<string, string>;
};

export class FcmSender {
  private cachedToken: { value: string; expiresAt: number } | undefined;
  private pendingToken: Promise<string> | undefined;

  constructor(
    private readonly projectId: string,
    private readonly credentialFile: string,
    private readonly transport: typeof fetch = fetch,
    private readonly loadFile: (path: string) => Promise<string> = (path) => readFile(path, 'utf8'),
  ) {}

  async send(message: PushMessage): Promise<void> {
    const token = await this.accessToken();
    let response: Response;
    try {
      response = await this.transport(
        `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(this.projectId)}/messages:send`,
        {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(8000),
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: {
              token: message.token,
              notification: { title: message.title, body: message.body },
              data: message.data,
              android: {
                priority: 'high',
                ttl: '86400s',
                notification: {
                  sound: 'default',
                  channel_id: message.data.kind === 'message' ? 'messages' : 'activity',
                },
              },
            },
          }),
        },
      );
    } catch {
      throw new PushFailure('FCM_NETWORK', true);
    }
    if (response.ok) return;
    if (response.status === 401) this.cachedToken = undefined;
    const result = (await response.json().catch(() => null)) as {
      error?: { details?: { errorCode?: string }[] };
    } | null;
    const unregistered =
      result?.error?.details?.some((d) => d.errorCode === 'UNREGISTERED') ?? false;
    throw new PushFailure(
      unregistered ? 'FCM_UNREGISTERED' : `FCM_HTTP_${response.status}`,
      [401, 429, 500, 502, 503, 504].includes(response.status),
      unregistered,
    );
  }

  private accessToken(): Promise<string> {
    if (this.cachedToken && this.cachedToken.expiresAt > Date.now() + 60_000)
      return Promise.resolve(this.cachedToken.value);
    if (this.pendingToken) return this.pendingToken;
    this.pendingToken = this.refreshToken().finally(() => {
      this.pendingToken = undefined;
    });
    return this.pendingToken;
  }

  private async refreshToken(): Promise<string> {
    try {
      const credentials = credentialsSchema.parse(
        JSON.parse(await this.loadFile(this.credentialFile)),
      );
      if (credentials.project_id !== this.projectId) throw new Error('project mismatch');
      const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');
      const now = Math.floor(Date.now() / 1000);
      const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
        iss: credentials.client_email,
        scope: 'https://www.googleapis.com/auth/firebase.messaging',
        aud: 'https://oauth2.googleapis.com/token',
        iat: now,
        exp: now + 3600,
      })}`;
      const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(credentials.private_key).toString('base64url')}`;
      const response = await this.transport('https://oauth2.googleapis.com/token', {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }).toString(),
      });
      if (!response.ok) throw new Error('oauth failed');
      const result = z
        .object({ access_token: z.string().min(1), expires_in: z.number().positive().max(3600) })
        .parse(await response.json());
      this.cachedToken = {
        value: result.access_token,
        expiresAt: Date.now() + result.expires_in * 1000,
      };
      return result.access_token;
    } catch {
      throw new PushFailure('FCM_AUTH_UNAVAILABLE', true);
    }
  }
}
