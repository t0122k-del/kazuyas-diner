import { createServer } from 'node:http';
import { readFile, realpath } from 'node:fs/promises';
import { readFileSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, resolve, sep } from 'node:path';
import { generateRestaurantImage, RestaurantImageError, restaurantImagePrompt } from './server/restaurant-image.mjs';

const host = '127.0.0.1';
const port = 8000;
const origin = `http://${host}:${port}`;
const authority = `${host}:${port}`;
const root = await realpath(fileURLToPath(new URL('./public/', import.meta.url)));
const quotaFile = fileURLToPath(new URL('./.diner-image-quota.json', import.meta.url));
const monthFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit' });
const types = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.webp', 'image/webp'],
]);

function reserveImage() {
  const month = monthFormat.format(new Date());
  let saved;
  try {
    saved = JSON.parse(readFileSync(quotaFile, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const used = saved?.month === month ? saved.used : 0;
  if (!Number.isInteger(used) || used < 0) throw new Error('Invalid preview quota');
  if (used >= 2) throw new RestaurantImageError(429, '今月のAI画像生成2回分を使い切りました。');
  writeFileSync(quotaFile + '.tmp', JSON.stringify({ month, used: used + 1 }), { mode: 0o600 });
  renameSync(quotaFile + '.tmp', quotaFile);
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function imageRoute(req, res) {
  if (req.method !== 'POST' || req.headers.origin !== origin ||
      req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return json(res, 403, { error: '試験版の画面からご利用ください。' });
  }
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return json(res, 503, { error: 'OPENAI_API_KEYを設定すると、この試験版でAI生成を使えます。' });
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length <= 4096) chunks.push(chunk);
  }
  if (length > 4096) return json(res, 413, { error: '入力内容が長すぎます。' });
  let body;
  try { body = JSON.parse(Buffer.concat(chunks)); }
  catch { return json(res, 400, { error: '入力内容をご確認ください。' }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return json(res, 400, { error: '入力内容をご確認ください。' });
  }
  const prompt = restaurantImagePrompt(body);
  reserveImage();
  return json(res, 200, { photo: await generateRestaurantImage(apiKey, prompt, 'diner-local-preview') });
}

const server = createServer(async (req, res) => {
  try {
    if (req.headers.host !== authority) return json(res, 403, { error: '試験版のURLをご確認ください。' });
    const pathname = new URL(req.url, origin).pathname;
    if (pathname === '/api/restaurant-image') return await imageRoute(req, res);
    const path = resolve(root, '.' + decodeURIComponent(pathname === '/' ? '/premium-test.html' : pathname));
    if (req.method !== 'GET' || !path.startsWith(root + sep) || !types.has(extname(path))) {
      return json(res, 404, { error: 'ページが見つかりません。' });
    }
    const realPath = await realpath(path);
    if (!realPath.startsWith(root + sep)) return json(res, 404, { error: 'ページが見つかりません。' });
    const contents = await readFile(realPath);
    res.writeHead(200, { 'Content-Type': types.get(extname(realPath)), 'X-Content-Type-Options': 'nosniff' });
    res.end(contents);
  } catch (error) {
    if (error instanceof RestaurantImageError) return json(res, error.status, { error: error.message });
    if (error.code === 'ENOENT') return json(res, 404, { error: 'ページが見つかりません。' });
    return json(res, 500, { error: '試験版で処理できませんでした。' });
  }
});
server.listen(port, host, () => console.log(origin));
