import { createHash } from 'node:crypto';
import { generateRestaurantImage, RestaurantImageError, restaurantImagePrompt } from '../server/restaurant-image.mjs';

const accessCookie = '__Host-diner-access';
const refreshCookie = '__Host-diner-refresh';
const maxStores = 2;
const priceYen = 480;
const genres = new Set(['chinese', 'bistro', 'cafe', 'washoku', 'izakaya', 'teppan', 'ethnic', 'yoshoku']);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const blockedSubscription = new Set(['active', 'trialing', 'past_due', 'unpaid', 'incomplete', 'paused']);

class ReplyError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function config() {
  const { BILLING_MODE: mode, BILLING_ORIGIN: origin, STRIPE_SECRET_KEY: stripe,
    STRIPE_PREMIUM_PRICE_ID: price, SUPABASE_URL: dbUrl, SUPABASE_ANON_KEY: anon,
    SUPABASE_SERVICE_ROLE_KEY: admin } = process.env;
  const live = mode === 'live';
  if (!['live', 'test'].includes(mode) || !origin || !dbUrl || !anon || !admin ||
      !/^price_[a-zA-Z0-9]+$/.test(price ?? '') || !stripe?.startsWith(live ? 'sk_live_' : 'sk_test_')) return null;
  try {
    const site = new URL(origin);
    const db = new URL(dbUrl);
    if (site.protocol !== 'https:' || site.origin !== origin ||
      db.protocol !== 'https:' || db.origin !== dbUrl) return null;
    return { mode, live, origin, stripe, price, dbUrl, anon, admin };
  } catch {
    return null;
  }
}

function json(headers, body, status = 200) {
  return Response.json(body, { status, headers });
}

function cookie(headers, name, value, age) {
  headers.append('set-cookie', `${name}=${encodeURIComponent(value)}; Max-Age=${age}; Path=/; Secure; HttpOnly; SameSite=Lax`);
}

function getCookie(request, name) {
  const candidate = request.headers.get('cookie')?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(name + '='));
  try { return candidate ? decodeURIComponent(candidate.slice(name.length + 1)) : ''; }
  catch { return ''; }
}

function sessionCookies(headers, session) {
  cookie(headers, accessCookie, session.access_token, Math.min(3600, session.expires_in || 3600));
  cookie(headers, refreshCookie, session.refresh_token, 60 * 60 * 24 * 30);
}

function clearCookies(headers) {
  cookie(headers, accessCookie, '', 0);
  cookie(headers, refreshCookie, '', 0);
}

async function remote(url, options) {
  return fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(5500) });
}

function supabase(conf, path, { method = 'GET', token, role = 'auth', body, prefer } = {}) {
  const key = role === 'admin' ? conf.admin : conf.anon;
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (role === 'admin' || token) headers.authorization = 'Bearer ' + (token || key);
  if (prefer) headers.prefer = prefer;
  return remote(conf.dbUrl + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
}

async function db(conf, path, options) {
  const result = await supabase(conf, '/rest/v1/' + path, { ...options, role: 'admin' });
  if (!result.ok) throw new Error('Database request failed');
  const raw = await result.text();
  return raw ? JSON.parse(raw) : null;
}

async function stripe(conf, path, fields, idempotency) {
  const headers = { authorization: 'Bearer ' + conf.stripe };
  if (fields) headers['content-type'] = 'application/x-www-form-urlencoded';
  if (idempotency) headers['idempotency-key'] = idempotency;
  const result = await remote('https://api.stripe.com/v1/' + path, {
    method: fields ? 'POST' : 'GET', headers, body: fields ? new URLSearchParams(fields) : undefined,
  });
  if (!result.ok) throw new Error('Billing provider request failed');
  return result.json();
}

async function authUser(conf, request, headers) {
  const access = getCookie(request, accessCookie);
  if (access) {
    const response = await supabase(conf, '/auth/v1/user', { token: access });
    if (response.ok) return { user: await response.json(), access };
    if (![401, 403].includes(response.status)) throw new Error('Auth unavailable');
  }
  const refresh = getCookie(request, refreshCookie);
  if (!refresh) return null;
  const response = await supabase(conf, '/auth/v1/token?grant_type=refresh_token', {
    method: 'POST', body: { refresh_token: refresh },
  });
  if (!response.ok) {
    if (response.status >= 500 || response.status === 429) throw new Error('Auth unavailable');
    clearCookies(headers);
    return null;
  }
  const session = await response.json();
  sessionCookies(headers, session);
  return { user: session.user, access: session.access_token };
}

function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ReplyError(400, 'メールアドレスをご確認ください。');
  }
  return email;
}

async function customerFor(conf, user, create = false) {
  const query = 'diner_billing_customers?select=customer&user_id=eq.' + user.id + '&live=eq.' + conf.live;
  const [row] = await db(conf, query);
  if (row || !create) return row?.customer || '';
  const customer = await stripe(conf, 'customers', { email: user.email, 'metadata[diner_user]': user.id },
    'diner-customer-' + user.id);
  await db(conf, 'diner_billing_customers?on_conflict=user_id,live', {
    method: 'POST', body: { user_id: user.id, live: conf.live, customer: customer.id },
    prefer: 'resolution=ignore-duplicates,return=minimal',
  });
  const [saved] = await db(conf, query);
  if (!saved) throw new Error('Customer mapping unavailable');
  return saved.customer;
}

async function subscriptions(conf, customer) {
  if (!customer) return [];
  const result = await stripe(conf, 'subscriptions?' + new URLSearchParams({ customer, status: 'all', limit: '100' }));
  if (result.has_more) throw new Error('Too many subscriptions to verify');
  return result.data.filter((sub) => sub.livemode === conf.live &&
    sub.items.data.some((item) => item.price.id === conf.price));
}

function isPremium(subs) {
  return subs.some((sub) => ['active', 'trialing'].includes(sub.status));
}

function monthInJapan() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit' })
    .format(new Date()) + '-01';
}

async function currentStatus(conf, user) {
  const anonymous = { enabled: true, mode: conf.mode, signedIn: false, premium: false, remaining: 0 };
  if (!user) return anonymous;
  const [customer, created] = await Promise.all([
    customerFor(conf, user),
    db(conf, 'diner_premium_stores?select=id,name,genre,description,month_jst&order=created_at.asc&user_id=eq.' +
      user.id + '&live=eq.' + conf.live),
  ]);
  const subs = await subscriptions(conf, customer);
  const premium = isPremium(subs);
  const month = monthInJapan();
  return { ...anonymous, signedIn: true, email: user.email, premium, manageable: !!customer,
    subscriptionPending: !premium && subs.some((sub) => blockedSubscription.has(sub.status)),
    remaining: premium ? Math.max(0, maxStores - created.filter((row) => row.month_jst === month).length) : 0,
    stores: created.map((row) => ({ id: row.id, name: row.name, genre: row.genre, desc: row.description })),
  };
}

async function checkout(conf, user) {
  const price = await stripe(conf, 'prices/' + conf.price);
  if (!price.active || price.livemode !== conf.live || price.currency !== 'jpy' || price.unit_amount !== priceYen ||
      price.recurring?.interval !== 'month' || price.recurring.interval_count !== 1) {
    throw new ReplyError(503, 'Premiumの料金設定を確認中です。');
  }
  const customer = await customerFor(conf, user, true);
  const subs = await subscriptions(conf, customer);
  if (subs.some((sub) => blockedSubscription.has(sub.status))) {
    throw new ReplyError(409, '契約が見つかりました。契約管理を開いて状態をご確認ください。');
  }
  const reservation = await db(conf, 'rpc/diner_reserve_checkout', {
    method: 'POST', body: { p_user: user.id, p_live: conf.live },
  });
  const session = await stripe(conf, 'checkout/sessions', {
    customer, mode: 'subscription', 'line_items[0][price]': conf.price, 'line_items[0][quantity]': '1',
    'payment_method_types[0]': 'card', locale: 'ja', expires_at: String(reservation.expires_at),
    success_url: conf.origin + '/?billing=returned#plan', cancel_url: conf.origin + '/#plan',
  }, 'diner-checkout-' + user.id + '-' + reservation.number);
  if (!session.url) throw new ReplyError(409, '決済画面の状態を確認するため、少し待ってからプラン画面を開き直してください。');
  return { url: session.url };
}

async function createStore(conf, user, body) {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.desc === 'string' ? body.desc.trim() : '';
  if (!/^[0-9a-f]{24}$/.test(body.requestId ?? '') || !name || name.length > 100 ||
      description.length > 200 || !genres.has(body.genre)) throw new ReplyError(400, '店舗情報をご確認ください。');
  if (!isPremium(await subscriptions(conf, await customerFor(conf, user)))) {
    throw new ReplyError(403, '新規店舗の追加にはPremiumが必要です。');
  }
  const result = await db(conf, 'rpc/diner_create_premium_store', { method: 'POST',
    body: { p_user: user.id, p_live: conf.live, p_id: body.requestId,
      p_name: name, p_genre: body.genre, p_description: description },
  });
  if (!result.store) throw new ReplyError(409, '今月は2店舗を追加済みです。翌月1日から新しく追加できます。');
  return result;
}

async function restaurantImage(conf, user, { action, genre, mood }) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new ReplyError(503, 'このサイトではAI画像生成がまだ有効になっていません。');
  const kind = action === 'generate-menu-background' ? 'menu' : 'facade';
  const prompt = restaurantImagePrompt({ kind, genre, mood });
  if (!isPremium(await subscriptions(conf, await customerFor(conf, user)))) {
    throw new ReplyError(403, 'AI画像生成にはPremiumが必要です。');
  }
  const globalLimit = Number(process.env.DINER_IMAGE_MONTHLY_LIMIT ?? 20);
  if (!Number.isSafeInteger(globalLimit) || globalLimit < 1 || globalLimit > 1000) {
    throw new ReplyError(503, 'AI画像生成の月間上限の設定をご確認ください。');
  }
  const reservation = await db(conf, 'rpc/diner_reserve_storefront_image', {
    method: 'POST', body: { p_user: user.id, p_live: conf.live, p_global_limit: globalLimit },
  });
  if (reservation !== 'reserved') {
    const message = reservation === 'account-limit' ? '今月のAI画像生成2回分を使い切りました。'
      : '今月のサイト全体のAI画像生成枠に達しました。';
    throw new ReplyError(429, message);
  }
  const safetyIdentifier = createHash('sha256').update(user.id).digest('hex');
  return { photo: await generateRestaurantImage(apiKey, prompt, safetyIdentifier) };
}

export async function POST(request) {
  const headers = new Headers({ 'cache-control': 'no-store' });
  try {
    const conf = config();
    if (!conf) return json(headers, { enabled: false }, 503);
    if (request.headers.get('origin') !== conf.origin) return json(headers, { error: 'このURLでは契約機能を利用できません。' }, 403);
    if (!request.headers.get('content-type')?.startsWith('application/json')) return json(headers, { error: 'リクエストを確認できませんでした。' }, 415);
    let body;
    try {
      const raw = await request.text();
      if (raw.length > 4096) return json(headers, { error: 'リクエストが大きすぎます。' }, 413);
      body = JSON.parse(raw);
      if (body === null || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    } catch {
      return json(headers, { error: '入力内容を確認できませんでした。' }, 400);
    }
    if (body.action === 'send-code') {
      const email = emailAddress(body.email);
      const response = await supabase(conf, '/auth/v1/otp', { method: 'POST', body: { email, create_user: true } });
      if (!response.ok) throw new ReplyError(response.status === 429 ? 429 : 503, 'コードを送信できませんでした。少し待ってからお試しください。');
      return json(headers, { sent: true });
    }
    if (body.action === 'verify-code') {
      const email = emailAddress(body.email);
      if (!/^\d{6}$/.test(body.code ?? '')) throw new ReplyError(400, '6桁の確認コードを入力してください。');
      const response = await supabase(conf, '/auth/v1/verify', {
        method: 'POST', body: { email, token: body.code, type: 'email' },
      });
      if (!response.ok) throw new ReplyError(400, '確認コードが正しいか、有効期限をご確認ください。');
      sessionCookies(headers, await response.json());
      return json(headers, { signedIn: true });
    }
    const session = await authUser(conf, request, headers);
    const user = session?.user;
    if (user && !uuid.test(user.id)) throw new Error('Invalid authentication response');
    if (body.action === 'status') return json(headers, await currentStatus(conf, user));
    if (!user) throw new ReplyError(401, 'プラン画面でログインしてください。');
    if (body.action === 'logout') {
      const response = await supabase(conf, '/auth/v1/logout?scope=local', { method: 'POST', token: session.access });
      if (!response.ok && response.status !== 401) throw new Error('Auth unavailable');
      clearCookies(headers);
      return json(headers, { signedIn: false });
    }
    if (body.action === 'checkout') return json(headers, await checkout(conf, user));
    if (['generate-storefront', 'generate-menu-background'].includes(body.action)) {
      return json(headers, await restaurantImage(conf, user, body));
    }
    if (body.action === 'create-store') return json(headers, await createStore(conf, user, body));
    if (body.action === 'portal') {
      const customer = await customerFor(conf, user);
      if (!customer) throw new ReplyError(404, '契約情報が見つかりません。');
      const portal = await stripe(conf, 'billing_portal/sessions', { customer, return_url: conf.origin + '/#plan' });
      return json(headers, { url: portal.url });
    }
    return json(headers, { error: '操作を確認できませんでした。' }, 400);
  } catch (error) {
    if (error instanceof ReplyError || error instanceof RestaurantImageError) {
      return json(headers, { error: error.message }, error.status);
    }
    return json(headers, { error: '契約サービスに接続できませんでした。時間をおいてお試しください。' }, 502);
  }
}
