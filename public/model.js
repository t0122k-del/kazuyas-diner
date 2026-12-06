'use strict';

const dinerModel = (() => {
  const trial = typeof dinerPremiumTrial === 'undefined' ? null : dinerPremiumTrial;
  const key = trial?.key ?? 'kazuyas-diner-web-v1';
  const legacyKey = 'kazuya-diner-m2-v02';
  const genres = {
    chinese: { label: '町中華', image: 'assets/chinese.webp', menuTitle: 'お品書き' },
    bistro: { label: '洋食ビストロ', image: 'assets/bistro.webp', menuTitle: 'Menu' },
    cafe: { label: 'カフェ', image: 'assets/cafe.webp', menuTitle: 'カフェメニュー' },
    washoku: { label: '和食料理屋', image: 'assets/washoku.webp', menuTitle: 'お品書き' },
    izakaya: { label: '大衆居酒屋', image: 'assets/izakaya.webp', menuTitle: '酒場のお品書き' },
    teppan: { label: '鉄板焼き', image: 'assets/teppan.webp', menuTitle: '鉄板焼きメニュー' },
    ethnic: { label: 'エスニック料理屋', image: 'assets/ethnic.webp', menuTitle: 'スパイス食堂のメニュー' },
    yoshoku: { label: '大衆洋食堂', image: 'assets/yoshoku.webp', menuTitle: '洋食メニュー' },
  };
  const menuSectionLabels = {
    appetizer: '前菜', rice: 'ご飯類', meat: '肉料理', fish: '魚料理', fried: '揚げ物',
    dimsum: '点心', noodles: '麺類', dessert: 'デザート', salad: 'サラダ', soup: 'スープ',
    main: 'メイン', pasta: 'パスタ', drink: 'ドリンク', side: '小鉢', sashimi: 'お造り',
    grilled: '焼き物', simmered: '煮物', snack: 'おつまみ', skewer: '串焼き',
    vegetables: '野菜', seafood: '魚介', bread: 'パン・サンドイッチ', curry: 'カレー',
    other: 'その他', sauce: 'ソース・ドレッシング', unclassified: '未分類',
  };
  const menuSections = {
    chinese: ['appetizer', 'rice', 'meat', 'fish', 'fried', 'dimsum', 'noodles', 'dessert'],
    bistro: ['appetizer', 'salad', 'soup', 'main', 'pasta', 'dessert', 'drink', 'other'],
    cafe: ['bread', 'main', 'salad', 'soup', 'dessert', 'drink', 'other'],
    washoku: ['side', 'sashimi', 'grilled', 'simmered', 'fried', 'rice', 'noodles', 'dessert', 'other'],
    izakaya: ['snack', 'sashimi', 'skewer', 'grilled', 'fried', 'rice', 'noodles', 'drink', 'other'],
    teppan: ['appetizer', 'vegetables', 'seafood', 'meat', 'rice', 'dessert', 'drink', 'other'],
    ethnic: ['appetizer', 'salad', 'main', 'curry', 'rice', 'noodles', 'dessert', 'drink', 'other'],
    yoshoku: ['appetizer', 'salad', 'soup', 'main', 'rice', 'pasta', 'dessert', 'drink', 'other'],
  };
  const sampleSections = {
    r1: 'main', r4: 'salad', r5: 'soup', r6: 'dimsum', r7: 'rice',
    'sample-washoku-dish': 'grilled', 'sample-izakaya-dish': 'skewer', 'sample-teppan-dish': 'meat',
    'sample-ethnic-dish': 'rice', 'sample-yoshoku-dish': 'rice',
  };
  const photoFilenames = {
    r1: 'hamburg', r2: 'demiglace', r3: 'vinaigrette', r4: 'green-salad',
    r5: 'onion-soup', r6: 'gyoza', r7: 'fried-rice',
  };
  const samplePhotos = new Map([
    ...sampleData.recipes.filter(({ id }) => Object.hasOwn(photoFilenames, id))
      .map((recipe) => [recipe.id, { ...recipe, filename: photoFilenames[recipe.id] }]),
    ...sampleRestaurantAdditions.map(({ recipe, photo }) => [recipe.id, { ...recipe, filename: photo }]),
  ]);
  const sampleMenuVersion = 2;
  const maxPhotoLength = 96 * 1024;
  const maxFacadeLength = 180 * 1024;
  const photoPattern = /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/;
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

  function normalizePhoto(photo, max = maxPhotoLength) {
    if (photo === undefined || photo === null) return photo;
    if (typeof photo !== 'string' || photo.length > max || !photoPattern.test(photo)) invalid();
    return photo;
  }

  function recipePhotoSource(recipe) {
    if (recipe.photo !== undefined) return recipe.photo;
    const sample = samplePhotos.get(recipe.id);
    return sample && sample.name === recipe.name && sample.category === recipe.category
      ? 'assets/dishes/' + sample.filename + '.webp' : null;
  }

  function menuSection(recipe, store) {
    if (recipe.category === 'sauce') return 'sauce';
    const options = menuSections[store.genre];
    const saved = recipe.menuSections?.[store.id];
    if (saved === 'unclassified' || options.includes(saved)) return saved;
    const sample = samplePhotos.get(recipe.id);
    const suggested = sample?.name === recipe.name ? sampleSections[recipe.id] : null;
    return options.includes(suggested) ? suggested : 'unclassified';
  }

  function addSampleEntries(source, records, field) {
    if (source.sampleMenuVersion === sampleMenuVersion) return records;
    const existingIds = new Set(records.map((record) => record?.id));
    const newRecords = sampleRestaurantAdditions.map((entry) => entry[field])
      .filter((record) => !existingIds.has(record.id));
    return [...records, ...newRecords];
  }

  function normalize(source) {
    if (!source || (source.version !== undefined && source.version !== 1)) invalid();
    if (!trial && Object.hasOwn(source, 'premiumTrial')) invalid();
    const stores = unique(addSampleEntries(source, array(source.stores), 'store').map((store) => {
      if (!store || !Object.hasOwn(genres, store.genre)) invalid();
      return {
        id: id(store.id), name: string(store.name, fields.title, true), genre: store.genre,
        desc: string(store.desc, fields.short),
        facade: normalizePhoto(store.facade, maxFacadeLength),
        menuBackground: normalizePhoto(store.menuBackground, maxFacadeLength),
      };
    }));
    const storeById = new Map(stores.map((store) => [store.id, store]));
    const recipes = unique(addSampleEntries(source, array(source.recipes), 'recipe').map((recipe) => {
      if (!recipe || !['main', 'sauce'].includes(recipe.category)) invalid();
      const listed = [...new Set(array(recipe.stores).map(id))].filter((storeId) => storeById.has(storeId));
      const sections = Object.fromEntries(listed.flatMap((storeId) => {
        const section = recipe.menuSections?.[storeId];
        return section === 'unclassified' || menuSections[storeById.get(storeId).genre].includes(section)
          ? [[storeId, section]] : [];
      }));
      return {
        id: id(recipe.id), name: string(recipe.name, fields.title, true), category: recipe.category,
        emoji: string(recipe.emoji, 32), minutes: string(recipe.minutes, fields.title),
        photo: normalizePhoto(recipe.photo),
        steps: string(recipe.steps, fields.long), notes: string(recipe.notes, fields.long),
        stores: listed, menuSections: sections,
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
    const premiumStoreIds = [...new Set(array(source.premiumStoreIds ?? []).map(id))];
    const state = { version: 1, sampleMenuVersion, stores, recipes, order, checked, premiumStoreIds };
    if (trial) state.premiumTrial = trial.ledger(source.premiumTrial);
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
      const previous = (persisted || trial) ? null : localStorage.getItem(legacyKey);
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

  return { key, trial, genres, fields, maxPhotoLength, maxFacadeLength, recipePhotoSource, storageError,
    menuSections, menuSectionLabels, menuSection,
    newId, normalize, initial, openStorage, reconcile, shopping };
})();
