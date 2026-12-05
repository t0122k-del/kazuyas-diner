'use strict';

const dinerModel = (() => {
  const key = 'kazuyas-diner-web-v1';
  const legacyKey = 'kazuya-diner-m2-v02';
  const genres = {
    chinese: { label: '町中華', image: 'assets/chinese.webp' },
    bistro: { label: '洋食ビストロ', image: 'assets/bistro.webp' },
    cafe: { label: 'カフェ', image: 'assets/cafe.webp' },
    washoku: { label: '和食', image: 'assets/washoku.webp' },
  };
  const fields = { title: 100, quantity: 100, short: 200, long: 12000 };
  const idPattern = /^[a-zA-Z0-9_-]{1,80}$/;
  const units = 'kg|g|mg|mL|ml|L|l|cc|個|枚|本|袋|玉|杯|片|缶|束|合|人分|大さじ|小さじ';
  const amountPattern = new RegExp('^(\\d{1,8}(?:\\.\\d{1,6})?)\\s*(' + units + ')$');
  const spoonPattern = /^(大さじ|小さじ)\s*(\d{1,8}(?:\.\d{1,6})?)$/;
  const storageError = 'このブラウザでデータを保存できません。データ管理からJSONを書き出せます。';

  function newId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) =>
      byte.toString(16).padStart(2, '0')).join('');
  }

  function invalid() {
    throw new Error('Kazuya’s Dinerのバックアップ形式を確認してください。');
  }

  function array(value) {
    if (!Array.isArray(value)) invalid();
    return value;
  }

  function string(value, max, required = false) {
    if (value == null && !required) return '';
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) invalid();
    return value.trim();
  }

  function id(value) {
    if (typeof value !== 'string' || !idPattern.test(value)) invalid();
    return value;
  }

  function unique(records) {
    if (new Set(records.map((record) => record.id)).size !== records.length) invalid();
    return records;
  }

  function normalize(source) {
    if (!source || (source.version !== undefined && source.version !== 1)) invalid();
    const stores = unique(array(source.stores).map((store) => {
      if (!store || !Object.hasOwn(genres, store.genre)) invalid();
      return {
        id: id(store.id), name: string(store.name, fields.title, true), genre: store.genre,
        desc: string(store.desc, fields.short),
      };
    }));
    const storeIds = new Set(stores.map((store) => store.id));
    const recipes = unique(array(source.recipes).map((recipe) => {
      if (!recipe || !['main', 'sauce'].includes(recipe.category)) invalid();
      return {
        id: id(recipe.id), name: string(recipe.name, fields.title, true), category: recipe.category,
        emoji: string(recipe.emoji, 32), minutes: string(recipe.minutes, fields.title),
        steps: string(recipe.steps, fields.long), notes: string(recipe.notes, fields.long),
        stores: [...new Set(array(recipe.stores).map(id))].filter((storeId) => storeIds.has(storeId)),
        ingredients: unique(array(recipe.ingredients).map((item) => {
          if (!item || (item.omitted !== undefined && typeof item.omitted !== 'boolean')) invalid();
          return { id: id(item.id), name: string(item.name, fields.title, true),
            qty: string(item.qty, fields.quantity), omitted: item.omitted === true };
        })),
      };
    }));
    const recipeMap = new Map(recipes.map((recipe) => [recipe.id, recipe]));
    const order = unique(array(source.order).map((entry, index) => {
      if (!entry) invalid();
      const recipeId = id(entry.recipeId);
      const orderId = source.version === 1 || entry.id !== undefined ? id(entry.id) : 'legacy-' + (index + 1);
      const sauceId = entry.sauceId ? id(entry.sauceId) : '';
      const excluded = [...new Set(array(entry.excluded ?? []).map(id))];
      return { id: orderId, recipeId, sauceId, excluded };
    })).filter((entry) => recipeMap.has(entry.recipeId));
    const checked = source.checked ?? {};
    if (typeof checked !== 'object' || !checked || Array.isArray(checked)) invalid();
    const state = { version: 1, stores, recipes, order, checked };
    return reconcile(state);
  }

  function initial() {
    return normalize(sampleData);
  }

  function quantity(raw) {
    const normalized = raw.normalize('NFKC').trim();
    const postfix = normalized.match(amountPattern);
    const prefix = normalized.match(spoonPattern);
    if (!postfix && !prefix) return null;
    const [amount, unit] = postfix ? postfix.slice(1) : [prefix[2], prefix[1]];
    const [whole, decimals = ''] = amount.split('.');
    return { unit: ({ ml: 'mL', l: 'L' })[unit] ?? unit,
      micro: BigInt(whole) * 1000000n + BigInt(decimals.padEnd(6, '0')) };
  }

  function displayAmount(micro, unit) {
    const whole = micro / 1000000n;
    const decimals = (micro % 1000000n).toString().padStart(6, '0').replace(/0+$/, '');
    const number = decimals ? whole + '.' + decimals : whole.toString();
    return ['大さじ', '小さじ'].includes(unit) ? unit + number : number + unit;
  }

  function shopping(state) {
    const recipes = new Map(state.recipes.map((recipe) => [recipe.id, recipe]));
    const groups = new Map();
    for (const entry of state.order) {
      const excluded = new Set(entry.excluded);
      for (const recipeId of [entry.recipeId, entry.sauceId]) {
        const recipe = recipes.get(recipeId);
        if (!recipe) continue;
        for (const item of recipe.ingredients) {
          if (item.omitted || excluded.has(item.id)) continue;
          const numeric = quantity(item.qty);
          const member = JSON.stringify([entry.id, recipeId, item.id, item.qty]);
          const groupId = numeric ? JSON.stringify([item.name, numeric.unit]) : member;
          const group = groups.get(groupId);
          if (group) {
            group.micro += numeric.micro;
            group.members.push(member);
          } else {
            groups.set(groupId, { name: item.name, qty: item.qty, members: [member],
              unit: numeric?.unit, micro: numeric?.micro });
          }
        }
      }
    }
    return [...groups.values()].map((group) => {
      const qty = group.unit ? displayAmount(group.micro, group.unit) : group.qty;
      const identity = JSON.stringify([group.name, qty, group.members.sort()]);
      return { key: identity, name: group.name, qty, checked: state.checked[identity] === true };
    });
  }

  function reconcile(state) {
    const recipeMap = new Map(state.recipes.map((recipe) => [recipe.id, recipe]));
    const order = state.order.flatMap((entry) => {
      const recipe = recipeMap.get(entry.recipeId);
      if (!recipe) return [];
      const sauce = recipeMap.get(entry.sauceId);
      const activeSauce = recipe.category === 'main' && sauce?.category === 'sauce' ? sauce : null;
      const ingredients = new Set([...recipe.ingredients, ...(activeSauce?.ingredients ?? [])]
        .map((item) => item.id));
      return [{ ...entry, sauceId: activeSauce?.id ?? '',
        excluded: entry.excluded.filter((ingredientId) => ingredients.has(ingredientId)) }];
    });
    const updated = { ...state, order };
    const checked = Object.fromEntries(shopping(updated).filter((item) => item.checked)
      .map((item) => [item.key, true]));
    return { ...updated, checked };
  }

  function openStorage() {
    let persisted;
    try {
      persisted = localStorage.getItem(key);
      const previous = persisted ? null : localStorage.getItem(legacyKey);
      if (!persisted && !previous) return { data: initial(), persisted };
      try {
        return { data: normalize(JSON.parse(persisted ?? previous)), persisted };
      } catch {
        // Keep the stored value intact if it cannot be decoded.
        return { data: initial(), persisted, issue: '保存データを読み込めなかったため、サンプルを表示しています。',
          readOnly: true };
      }
    } catch {
      return { data: initial(), persisted, issue: storageError, temporary: true };
    }
  }

  return { key, genres, fields, storageError, newId, normalize, initial, openStorage, reconcile, shopping };
})();
