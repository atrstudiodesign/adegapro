import { randomBytes } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PIN = /^\d{4,8}$/;
const CODE = /^\d{6,10}$/;
const GRANT = /^[a-f0-9]{64}$/;
const DISALLOWED = 'Não foi possível validar a recuperação. Confira o PIN temporário ou solicite outro.';

export function createHandler({ env = process.env, request = fetch } = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.method !== 'POST') return res.status(405).json({ message: 'Método não permitido.' });
    const token = req.headers.authorization;
    if (typeof token !== 'string' || !/^Bearer [\w.-]+$/.test(token)) {
      return res.status(401).json({ message: 'Entre na conta administrativa do Adega Pro para continuar.' });
    }
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_SECRET_KEY, SUPABASE_PUBLISHABLE_KEY, SUPABASE_ANON_KEY,
      PIN_RECOVERY_ENABLED, PIN_RECOVERY_ORIGIN } = env;
    const serviceKey = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_SECRET_KEY;
    const anonKey = SUPABASE_PUBLISHABLE_KEY || SUPABASE_ANON_KEY;
    const origin = PIN_RECOVERY_ORIGIN || 'https://adegapro.vercel.app';
    if (!SUPABASE_URL || !serviceKey || !anonKey || PIN_RECOVERY_ENABLED !== '1' ||
        !/^https:\/\/[a-z0-9.-]+$/i.test(origin)) {
      return res.status(503).json({ message: 'A recuperação por e-mail está indisponível. Fale com o suporte do Adega.' });
    }
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) return res.status(400).json({ message: 'Dados inválidos.' });
    const { action } = body;
    if (!(action === 'start' && UUID.test(body.operatorId || '')) &&
        !(action === 'verify' && typeof body.code === 'string' && CODE.test(body.code)) &&
        !(action === 'finish' && UUID.test(body.recoveryId || '') && GRANT.test(body.grant || '') && PIN.test(body.pin || ''))) {
      return res.status(400).json({ message: 'Dados inválidos.' });
    }
    const headers = { 'Content-Type': 'application/json' };
    try {
      const auth = await request(SUPABASE_URL + '/auth/v1/user', {
        headers: { apikey: anonKey, Authorization: token },
        signal: AbortSignal.timeout(8000),
      });
      if (auth.status === 401 || auth.status === 403) return res.status(401).json({ message: 'Entre novamente na conta do Adega Pro.' });
      if (!auth.ok) throw new Error();
      const user = await auth.json();
      if (!UUID.test(user.id || '') || !user.email_confirmed_at || !user.email) {
        return res.status(403).json({ message: 'Use a conta administrativa com e-mail confirmado.' });
      }
      async function rpc(p_action, params) {
        const response = await request(SUPABASE_URL + '/rest/v1/rpc/operator_pin_recovery', {
          method: 'POST',
          headers: { ...headers, apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
          body: JSON.stringify({ p_user: user.id, p_email: user.email, p_action, ...params }),
          signal: AbortSignal.timeout(8000),
        });
        if (!response.ok) throw new Error();
        return response.json();
      }

      async function authPost(path, data, bearer) {
        return request(SUPABASE_URL + '/auth/v1/' + path, {
          method: 'POST',
          headers: { ...headers, apikey: anonKey, ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
          body: JSON.stringify(data),
          signal: AbortSignal.timeout(8000),
        });
      }

      if (action === 'start') {
        const result = await rpc('start', { p_id: body.operatorId });
        if (result?.status === 'limited') return res.status(429).json({ message: 'Aguarde antes de pedir outro PIN temporário.' });
        if (!UUID.test(result?.id || '')) return res.status(403).json({ message: 'A recuperação só está disponível para administradores da loja.' });
        // Native Supabase email OTP. The route-specific template omits the generic login link.
        const delivery = await authPost('otp?redirect_to=' + encodeURIComponent(`${origin}/recuperar-pin`), {
          email: user.email, create_user: false,
        });
        if (delivery.status === 429) return res.status(429).json({ message: 'Aguarde antes de pedir outro PIN temporário.' });
        if (!delivery.ok) throw new Error();
        return res.status(200).json({ ok: true });
      }
      if (action === 'verify') {
        const challenge = await rpc('verify_attempt', { p_id: null });
        if (!UUID.test(challenge?.id || '')) return res.status(400).json({ message: DISALLOWED });
        const verified = await authPost('verify', { type: 'email', email: user.email, token: body.code });
        if (!verified.ok) return res.status(400).json({ message: DISALLOWED });
        const proof = await verified.json();
        if (!proof.access_token) return res.status(400).json({ message: DISALLOWED });
        // Never forward the temporary Supabase session to the client or revoke its regular session.
        const logout = await authPost('logout?scope=local', {}, proof.access_token);
        if (!logout.ok) throw new Error();
        if (proof.user?.id !== user.id) return res.status(400).json({ message: DISALLOWED });
        const grant = randomBytes(32).toString('hex');
        const result = await rpc('verified', { p_id: challenge.id, p_code: body.code, p_grant: grant });
        return result?.status === 'ok'
          ? res.status(200).json({ grant, recoveryId: challenge.id })
          : res.status(400).json({ message: DISALLOWED });
      }
      const result = await rpc('finish', { p_id: body.recoveryId, p_grant: body.grant, p_new_pin: body.pin });
      if (result?.status === "new_pin_required") return res.status(400).json({ message: "Escolha um PIN diferente do antigo e do temporário." });
      return result?.status === 'ok'
        ? res.status(200).json({ ok: true })
        : res.status(400).json({ message: DISALLOWED });
    } catch {
      return res.status(503).json({ message: 'Não foi possível concluir a recuperação agora. Tente mais tarde ou fale com o suporte.' });
    }
  };
}

export default createHandler();
