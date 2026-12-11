import { readFile } from 'node:fs/promises';
import { createPrivateKey, createSign, createPublicKey, verify } from 'node:crypto';
import { pathToFileURL } from 'node:url';

// Run on the VDS as the API's service user. Never print credentials, OAuth responses or tokens.
// FCM validate_only is unconditional: this check cannot deliver a notification.
export async function checkFcmServer({
  credentialFile,
  projectId = 'sosyospark',
  transport = fetch,
  loadFile = (file) => readFile(file, 'utf8'),
  now = () => Date.now(),
}) {
  const report = {
    credentialReadable: false,
    offlineSignatureVerified: false,
    googleAuthenticationPassed: false,
    fcmValidationPassed: false,
    notificationDeliveryTested: false,
    productionConfigurationChanged: false,
  };
  let phase = 'CREDENTIAL';
  try {
    if (!/^[a-z][a-z0-9-]{4,61}[a-z0-9]$/.test(projectId)) throw new Error('Invalid project');
    const credentials = JSON.parse(await loadFile(credentialFile));
    report.credentialReadable = true;
    if (
      credentials.type !== 'service_account' ||
      credentials.project_id !== projectId ||
      typeof credentials.client_email !== 'string' ||
      !/^[^\s@]+@[^\s@]+$/.test(credentials.client_email) ||
      typeof credentials.private_key !== 'string'
    )
      throw new Error('Invalid credentials');
    const key = createPrivateKey(credentials.private_key);
    if (key.asymmetricKeyType !== 'rsa') throw new Error('RSA key required');
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const issuedAt = Math.floor(now() / 1000);
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iss: credentials.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: issuedAt,
      exp: issuedAt + 3600,
    })}`;
    const signature = createSign('RSA-SHA256').update(unsigned).sign(key);
    if (!verify('RSA-SHA256', Buffer.from(unsigned), createPublicKey(key), signature))
      throw new Error('Signature failed');
    report.offlineSignatureVerified = true;
    phase = 'GOOGLE_AUTHENTICATION';
    const auth = await transport('https://oauth2.googleapis.com/token', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature.toString('base64url')}`,
      }),
    });
    report.googleAuthenticationHttpStatus = auth.status;
    if (!auth.ok) throw new Error('Authentication rejected');
    const token = await auth.json();
    if (typeof token?.access_token !== 'string' || !token.access_token.length)
      throw new Error('Invalid authentication response');
    report.googleAuthenticationPassed = true;
    phase = 'FCM_VALIDATION';
    const response = await transport(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`,
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${token.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          validate_only: true,
          message: {
            topic: 'sosyospark-server-validation',
            data: { kind: 'configuration-check' },
          },
        }),
      },
    );
    report.fcmValidationHttpStatus = response.status;
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      const reasons = [body?.error?.status];
      if (Array.isArray(body?.error?.details))
        for (const detail of body.error.details) reasons.push(detail?.reason);
      report.fcmFailureCategory = reasons.includes('SERVICE_DISABLED')
        ? 'SERVICE_DISABLED'
        : reasons.includes('PERMISSION_DENIED')
          ? 'PERMISSION_DENIED'
          : 'REQUEST_REJECTED';
      throw new Error('FCM validation rejected');
    }
    report.fcmValidationPassed = true;
    report.status = 'FCM_SERVER_CHECK_PASSED';
  } catch (error) {
    report.status = 'FCM_SERVER_CHECK_FAILED';
    report.failedPhase = phase;
    const code = error?.cause?.code ?? error?.code;
    if (['EAI_AGAIN', 'ENOTFOUND', 'ECONNREFUSED', 'ETIMEDOUT', 'EACCES', 'ENOENT'].includes(code))
      report.failureCode = code;
    // All other errors are intentionally redacted: remote bodies may contain private values.
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await checkFcmServer({
    credentialFile:
      process.argv[2] ??
      process.env.FCM_SERVICE_ACCOUNT_FILE ??
      '/opt/sosyospark/shared/secrets/sosyospark-fcm.json',
    projectId: process.env.FCM_PROJECT_ID ?? 'sosyospark',
  });
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.fcmValidationPassed ? 0 : 1;
}
