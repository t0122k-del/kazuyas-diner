import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { generateRestaurantImage, restaurantImagePrompt, RestaurantImageError } from '../server/restaurant-image.mjs';

const cookieName = '__Host-diner-trial';
const lifetime = 60 * 60 * 24;
const accessCodePattern = /^[0-9a-f]{32,128}$/;
const trialAccount = '00000000-0000-0000-0000-000000000000';

function json(body, status = 200, session) {
  const headers = { 'cache-control': 'no-store' };
  if (session !== undefined) {
    headers['set-cookie'] = `${cookieName}=${session}; Path=/; Max-Age=${session ? lifetime : 0}; HttpOnly; Secure; SameSite=Lax`;
  }
  return Response.json(body, { status, headers });
}

function sameValue(left, right) {
  const hash = (value) => createHash('sha256').update(value).digest();
  return timingSafeEqual(hash(left), hash(right));
}

function signedSession(code, expires) {
  return expires + '.' + createHmac('sha256', code).update('diner-trial:' + expires).digest('hex');
}

function hasSession(request, code) {
  const entry = request.headers.get('cookie')?.split(';').map((value) => value.trim())
    .find((value) => value.startsWith(cookieName + '='));
  const token = entry?.slice(cookieName.length + 1) ?? '';
  const [expires] = token.split('.');
  return /^\d{10,11}\.[0-9a-f]{64}$/.test(token) &&
    Number(expires) > Math.floor(Date.now() / 1000) && sameValue(token, signedSession(code, expires));
}

async function generateTrialImage({ kind, genre, mood }) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const admin = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const dbUrl = process.env.SUPABASE_URL?.trim();
  const maxAttempts = Number(process.env.DINER_IMAGE_MONTHLY_LIMIT ?? 20);
  if (!apiKey || !admin || !dbUrl) {
    return json({ error: '画像生成にはOPENAI_API_KEYとSupabaseの生成回数設定が必要です。画像ファイルはそのまま選べます。' }, 503);
  }

  const database = new URL(dbUrl);
  if (database.protocol !== 'https:' || database.origin !== dbUrl ||
      !Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 1000) {
    return json({ error: '画像生成の設定をご確認ください。' }, 503);
  }
  const prompt = restaurantImagePrompt({ kind, genre, mood });
  const response = await fetch(database.origin + '/rest/v1/rpc/diner_reserve_storefront_image', {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: admin, authorization: 'Bearer ' + admin },
    body: JSON.stringify({ p_user: trialAccount, p_live: false, p_global_limit: maxAttempts }),
    redirect: 'error',
    signal: AbortSignal.timeout(5500),
  });
  if (!response.ok) return json({ error: 'Supabaseで画像生成用SQLを実行したかご確認ください。' }, 503);
  const reservation = await response.json();
  if (reservation === 'account-limit') return json({ error: '今月のAI画像生成2回分を使い切りました。' }, 429);
  if (reservation === 'global-limit') return json({ error: '今月のサイト全体のAI画像生成枠に達しました。' }, 429);
  if (reservation !== 'reserved') return json({ error: '画像生成枠を確認できませんでした。' }, 503);

  return json({ photo: await generateRestaurantImage(apiKey, prompt, 'diner-hosted-owner-trial') });
}

export async function POST(request) {
  const url = new URL(request.url);
  if (url.protocol !== 'https:' || request.headers.get('origin') !== url.origin) {
    return json({ error: '試験版と同じHTTPSアドレスから開いてください。' }, 403);
  }
  if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    return json({ error: '入力内容を確認できませんでした。' }, 415);
  }
  const code = process.env.DINER_TRIAL_ACCESS_CODE?.trim() ?? '';
  if (!accessCodePattern.test(code)) return json({ enabled: false, unlocked: false }, 503);

  let body;
  try {
    const raw = await request.text();
    if (raw.length > 4096) return json({ error: '入力内容が長すぎます。' }, 413);
    body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
  } catch {
    return json({ error: '入力内容を確認できませんでした。' }, 400);
  }

  if (body.action === 'status') return json({ enabled: true, unlocked: hasSession(request, code) });
  if (body.action === 'unlock') {
    const supplied = typeof body.code === 'string' ? body.code.trim() : '';
    if (!accessCodePattern.test(supplied) || !sameValue(supplied, code)) {
      return json({ error: '試験用コードをご確認ください。' }, 401);
    }
    const expires = Math.floor(Date.now() / 1000) + lifetime;
    return json({ unlocked: true }, 200, signedSession(code, expires));
  }
  if (!hasSession(request, code)) {
    return json({ error: '試験版を開き直し、試験用コードを入力してください。' }, 401);
  }
  if (body.action === 'logout') return json({ unlocked: false }, 200, '');
  if (body.action !== 'generate') return json({ error: '操作を確認できませんでした。' }, 400);
  try {
    return await generateTrialImage(body);
  } catch (error) {
    if (error instanceof RestaurantImageError) return json({ error: error.message }, error.status);
    return json({ error: '画像生成サービスに接続できませんでした。' }, 502);
  }
}
