const architecture = new Map([
  ['chinese', 'a modest Japanese neighborhood Chinese diner with a red awning and softly lit windows'],
  ['bistro', 'a small neighborhood bistro with painted timber and warm brass lighting'],
  ['cafe', 'a welcoming cafe with broad windows and subtle plants'],
  ['washoku', 'a Japanese restaurant with a timber lattice, muted fabric noren and stone approach'],
  ['izakaya', 'a relaxed Japanese izakaya with lanterns, sliding doors and weathered wood'],
  ['teppan', 'a neighborhood teppanyaki restaurant with a refined dark facade and warm interior lighting'],
  ['ethnic', 'an independent restaurant with the architectural details suggested by its cuisine'],
  ['yoshoku', 'a nostalgic Japanese Western-style diner with a glass display case and vintage details'],
]);

const paper = new Map([
  ['chinese', 'aged cream laminate, muted vermilion details and a few faint oil stains near the edges'],
  ['bistro', 'warm ivory card stock with fine restrained ink ornament near the corners'],
  ['cafe', 'cream uncoated paper with pale coffee-colored accents'],
  ['washoku', 'soft ivory washi with fine natural fibers and subtle indigo ornament'],
  ['izakaya', 'light warm straw paper with soft brush strokes confined to the edges'],
  ['teppan', 'light cream stock with subtle charcoal and bronze accents'],
  ['ethnic', 'warm pale paper with restrained geometric details at the corners'],
  ['yoshoku', 'pale cream vintage paper with a few subdued wine-red flourishes'],
]);

const moods = new Map([
  ['classic', 'classic, balanced and timeless'],
  ['warm', 'warm-toned and welcoming'],
  ['modern', 'clean, minimal and understated'],
  ['vintage', 'gently weathered, nostalgic and authentic'],
]);

export class RestaurantImageError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function restaurantImagePrompt({ kind, genre, mood = 'classic' } = {}) {
  if (!architecture.has(genre) || !moods.has(mood) || !['facade', 'menu'].includes(kind)) {
    throw new RestaurantImageError(400, '生成する画像の種類・ジャンル・雰囲気をご確認ください。');
  }

  const direction = 'Art direction: ' + moods.get(mood) + '.';
  if (kind === 'menu') {
    return [
      'Create a flat, front-facing restaurant menu paper background as a single edge-to-edge landscape texture.',
      'Material: ' + paper.get(genre) + '.',
      direction,
      'Keep the center and lower portion pale, blank and low contrast so readable dark menu text can be placed over it.',
      'Subtle decoration only at the outer edges. No writing, letters, calligraphy, numbers, food pictures, or logos.',
      'No table, book mock-up, hands, folds that cast shadows, frames or perspective. Fill the entire image with the paper.',
    ].join(' ');
  }
  return [
    'Create a single photorealistic exterior photograph of an original fictional restaurant on a street in Japan.',
    'Show the whole entrance and street-level facade, centered, with room at the edges for cropping.',
    'Natural eye-level architectural photography, believable everyday details, and no people in the foreground.',
    'No real brand logos or overlay captions. Use understated signage without readable words.',
    'Architecture: ' + architecture.get(genre) + '.',
    direction,
  ].join(' ');
}

export async function generateRestaurantImage(apiKey, prompt, safetyIdentifier) {
  let response;
  try {
    response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + apiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-image-2.6-flare', prompt, n: 1, size: '1536x1024', quality: 'low',
        output_format: 'jpeg', output_compression: 75, safety_identifier: safetyIdentifier,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(100_000),
    });
  } catch {
    throw new RestaurantImageError(502, '画像生成サービスから応答がありませんでした。生成枠は使用済みのままです。');
  }
  if (!response.ok) {
    throw new RestaurantImageError(response.status === 429 ? 429 : 502,
      '画像を生成できませんでした。APIの利用状況や入力内容をご確認ください。');
  }
  const base64 = (await response.json().catch(() => null))?.data?.[0]?.b64_json;
  if (typeof base64 !== 'string' || base64.length > 2_000_000 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(base64)) {
    throw new RestaurantImageError(502, '生成した画像を読み込めませんでした。');
  }
  return 'data:image/jpeg;base64,' + base64;
}
