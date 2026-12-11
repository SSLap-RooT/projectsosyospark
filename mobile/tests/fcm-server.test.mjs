import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { checkFcmServer } from '../scripts/check-fcm-server.mjs';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const credentials = {
  type: 'service_account',
  project_id: 'sosyospark',
  client_email: 'test@sosyospark.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};
const options = {
  credentialFile: '/private/test.json',
  loadFile: async () => JSON.stringify(credentials),
};

test('server check uses validation only, fixed destinations and never returns private credentials', async () => {
  const calls = [];
  const report = await checkFcmServer({
    ...options,
    transport: async (url, request) => {
      calls.push({ url, request });
      return calls.length === 1
        ? Response.json({ access_token: 'PRIVATE_TEST_TOKEN' })
        : Response.json({});
    },
  });
  assert.equal(report.status, 'FCM_SERVER_CHECK_PASSED');
  assert.equal(report.notificationDeliveryTested, false);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url, 'https://oauth2.googleapis.com/token');
  assert.equal(calls[1].url, 'https://fcm.googleapis.com/v1/projects/sosyospark/messages:send');
  assert.equal(JSON.parse(calls[1].request.body).validate_only, true);
  assert.ok(calls.every(({ request }) => request.redirect === 'error'));
  assert.ok(!JSON.stringify(report).includes('PRIVATE_TEST_TOKEN'));
  assert.ok(!JSON.stringify(report).includes('PRIVATE KEY'));
});

test('wrong project makes no network calls and unreadable keys produce a safe permission report', async () => {
  let calls = 0;
  const wrong = await checkFcmServer({
    ...options,
    projectId: 'another-project',
    transport: async () => {
      calls++;
      throw Error('unexpected network');
    },
  });
  assert.equal(calls, 0);
  assert.equal(wrong.failedPhase, 'CREDENTIAL');
  const denied = await checkFcmServer({
    ...options,
    loadFile: async () => {
      throw Object.assign(Error('SECRET_VALUE'), { code: 'EACCES' });
    },
  });
  assert.equal(denied.failureCode, 'EACCES');
  assert.ok(!JSON.stringify(denied).includes('SECRET_VALUE'));
});

test('FCM API disabled and permission errors are identified without leaking Google response bodies', async () => {
  let calls = 0;
  const report = await checkFcmServer({
    ...options,
    transport: async () =>
      ++calls === 1
        ? Response.json({ access_token: 'PRIVATE_TEST_TOKEN' })
        : Response.json(
            {
              error: {
                status: 'PERMISSION_DENIED',
                message: 'SECRET_VALUE',
                details: [{ reason: 'SERVICE_DISABLED' }],
              },
            },
            { status: 403 },
          ),
  });
  assert.equal(report.fcmFailureCategory, 'SERVICE_DISABLED');
  assert.equal(report.failedPhase, 'FCM_VALIDATION');
  assert.equal(report.fcmValidationPassed, false);
  assert.ok(!JSON.stringify(report).includes('SECRET_VALUE'));
  assert.ok(!JSON.stringify(report).includes('PRIVATE_TEST_TOKEN'));
});
