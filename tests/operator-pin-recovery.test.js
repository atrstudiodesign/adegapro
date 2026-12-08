import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHandler } from '../api/operator-pin-recovery.js';

const env = {
  SUPABASE_URL: 'https://supabase.invalid', SUPABASE_PUBLISHABLE_KEY: 'publishable',
  SUPABASE_SERVICE_ROLE_KEY: 'service', RESEND_API_KEY: 'mail', PIN_RECOVERY_FROM: 'teste@adega.invalid',
};
const userId = 'aaaaaaaa-0000-4000-a000-000000000001';
const operatorId = 'bbbbbbbb-0000-4000-a000-000000000002';
const recoveryId = 'cccccccc-0000-4000-a000-000000000003';
const email = 'admin@adega.invalid';
const auth = { id: userId, email, email_confirmed_at: '2026-12-08' };
const reply = (body, status = 200) => Response.json(body, { status });
async function call(handler, body, token = 'Bearer account') {
  const output = { headers: {} };
  await handler({ method: 'POST', headers: { authorization: token }, body }, {
    setHeader(key, value) { output.headers[key] = value; },
    status(value) { output.status = value; return this; },
    json(value) { output.body = value; },
  });
  return output;
}

test('not configured, no authorization, or unverified email: no message is sent', async () => {
  const unavailable = createHandler({ env: { ...env, RESEND_API_KEY: '' }, request: () => assert.fail('network forbidden') });
  assert.equal((await call(unavailable, {action:'start', operatorId})).status, 503);
  assert.equal((await call(unavailable, {action:'start', operatorId}, '')).status, 401);
  const invalid = createHandler({ env, request: url => {
    assert.match(url, /auth\/v1\/user$/);
    return reply({ ...auth, email_confirmed_at: null });
  }});
  assert.equal((await call(invalid, {action:'start', operatorId})).status, 403);
});

test('starts recovery only for verified account and never returns the code to the browser', async () => {
  let code;
  const customRequest = async (url, options) => {
    if (url.endsWith('/auth/v1/user')) return reply(auth);
    const payload = JSON.parse(options.body);
    if (url.endsWith('/rpc/operator_pin_recovery')) {
      assert.equal(payload.p_user, userId);
      assert.equal(payload.p_email, email);
      assert.equal(payload.p_id, operatorId);
      code = payload.p_code;
      assert.match(code, /^\d{8}$/);
      return reply({ id: recoveryId });
    }
    assert.equal(url, 'https://api.resend.com/emails');
    assert.deepEqual(payload.to, [email]);
    assert.match(payload.text, new RegExp('#recuperar-pin=' + recoveryId));
    assert.ok(payload.text.includes(code));
    assert.ok(payload.text.includes('não libera o PDV'));
    return reply({ id: 'mail-1' });
  };
  const result = await call(createHandler({ env, request: customRequest }), { action:'start', operatorId, email:'unknown@example.net' });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { ok: true });
  assert.equal(result.headers['Cache-Control'], 'private, no-store');
});

test('delivery rejection does not report success and does not expose provider response', async () => {
  const request = url => url.includes('/auth/') ? reply(auth) : url.includes('/rpc/')
    ? reply({ id: recoveryId }) : reply({ message: 'private provider error' }, 403);
  const result = await call(createHandler({ env, request }), { action:'start', operatorId });
  assert.equal(result.status, 503);
  assert.ok(!JSON.stringify(result).includes('private provider error'));
});

test('verification returns a one-time server grant; finish requires that grant', async () => {
  let grant;
  const request = (url, options) => {
    if (url.includes('/auth/')) return reply(auth);
    const data = JSON.parse(options.body);
    if (data.p_action === 'verify') {
      assert.equal(data.p_code, '01234567');
      assert.match(data.p_grant, /^[a-f0-9]{64}$/);
      grant = data.p_grant;
    } else {
      assert.equal(data.p_grant, grant);
      assert.equal(data.p_new_pin, '8361');
    }
    return reply({ status: 'ok' });
  };
  const handler = createHandler({ env, request });
  const verified = await call(handler, { action:'verify', recoveryId, code:'01234567' });
  assert.equal(verified.body.grant, grant);
  assert.equal((await call(handler, { action:'finish', recoveryId, pin:'8361' })).status, 400);
  assert.deepEqual((await call(handler, { action:'finish', recoveryId, pin:'8361', grant })).body, { ok: true });
});
