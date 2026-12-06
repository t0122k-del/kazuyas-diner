'use strict';

void (async () => {
  const { trial, genres, fields, maxPhotoLength, maxFacadeLength, recipePhotoSource, menuSections, menuSectionLabels, menuSection } = dinerModel;
  const root = document.getElementById('app');
  const notice = document.getElementById('notice');
  const dialog = document.getElementById('dialog');
  const toast = document.getElementById('toast');
  const count = document.getElementById('order-count');

  if (document.body.hasAttribute('data-premium-trial') && !trial) {
    root.innerHTML = '<h1>Premium試験版</h1><p>ZIPを展開し、premium-test.htmlを手元のブラウザで開いてください。</p>';
    return;
  }
  if (trial?.hosted) {
    const navigation = document.querySelectorAll('.masthead [href^="#"]');
    for (const item of navigation) item.hidden = true;
    if (!await trial.openHosted(root)) return;
    for (const item of navigation) item.hidden = false;
  }
  if (trial) document.getElementById('premium-trial-notice').hidden = false;

  let storage = dinerModel.openStorage();
  let route;
  let draft;
  let recipeSearch = '';
  let recipeFilter = 'all';
  let toastTimer;
  let shoppingItems = [];
  let focusBeforeDialog;
  let recipePhotoEdit;
  let storeImageEdit;
  const menuFilters = new Map();
  let billingState;
  let billingIssue = '';
  let pendingEmail = '';
  let nextStoreRequest;
  let billingCheck = 0;

  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const link = (to, label, style = 'secondary') =>
    `<a class="button ${style}" href="#${escape(to)}">${escape(label)}</a>`;
  const button = (action, label, style = 'secondary', id = '') =>
    `<button type="button" class="button ${style}" data-action="${action}" data-id="${escape(id)}">${escape(label)}</button>`;
  const back = (to, label) => `<a class="back-link" href="#${escape(to)}">${escape(label)}</a>`;
  const selected = (match) => match ? ' selected' : '';
  const checked = (match) => match ? ' checked' : '';
  const recipes = () => storage.data.recipes;
  const stores = () => storage.data.stores;
  const orders = () => storage.data.order;
  const findRecipe = (id) => recipes().find((recipe) => recipe.id === id);
  const findStore = (id) => stores().find((store) => store.id === id);
  const findOrder = (id) => orders().find((order) => order.id === id);
  const blankIngredient = () => ({ id: dinerModel.newId(), name: '', qty: '', omitted: false });

  function message(text) {
    toast.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.textContent = ''; }, 4000);
  }

  function commit(change, { recover = false } = {}) {
    if (storage.readOnly && !recover) {
      message('まず「データ管理」でバックアップを復元してください。');
      return false;
    }
    const next = dinerModel.reconcile(change);
    if (storage.temporary) {
      storage = { ...storage, data: next };
      message(dinerModel.storageError);
      return true;
    }
    try {
      if (localStorage.getItem(dinerModel.key) !== storage.persisted) {
        message('別のタブで更新されています。入力内容を控えてページを再読み込みしてください。');
        return false;
      }
      const serialized = JSON.stringify(next);
      localStorage.setItem(dinerModel.key, serialized);
      storage = { data: next, persisted: serialized };
      updateNotice();
      return true;
    } catch (error) {
      message(error.name === 'QuotaExceededError'
        ? 'ブラウザの保存容量に達しました。写真を減らしてから保存してください。'
        : 'データを保存できませんでした。ブラウザの空き容量や設定をご確認ください。');
      return false;
    }
  }

  function updateNotice() {
    notice.hidden = !storage.issue;
    notice.textContent = storage.issue || '';
  }

  function go(next) {
    if (location.hash.slice(1) === next) syncRoute(true);
    else location.hash = next;
  }

  function parseRoute() {
    // The skip link focuses the main landmark without changing the current view.
    if (location.hash === '#main-content' && route) return route;
    const [view = 'town', id = '', context = ''] = location.hash.slice(1).split('/');
    const defaultView = trial && !location.hash ? 'plan' : 'town';
    return { view: Object.hasOwn(pages, view) ? view : defaultView, id, context };
  }

  function syncRoute(focus = false) {
    if (location.hash === '#main-content' && route) {
      document.getElementById('main-content').focus();
      return;
    }
    route = parseRoute();
    const entry = route.view === 'order-item' ? findOrder(route.id) : null;
    draft = { sauceId: entry?.sauceId ?? '', excluded: new Set(entry?.excluded ?? []) };
    nextStoreRequest = undefined;
    draw();
    if (!trial && (route.view === 'plan' || (route.view === 'store-form' && route.id === 'new' && !billingState))) {
      refreshBilling();
    }
    if (focus) {
      const heading = root.querySelector('h1');
      heading?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function currentTab() {
    if (['town', 'store', 'store-form', 'plan'].includes(route.view)) return 'town';
    if (route.view === 'recipe' && findStore(route.context)) return 'town';
    if (route.view === 'order-item') return 'order';
    if (['recipe', 'recipe-form'].includes(route.view)) return 'recipes';
    return route.view;
  }

  function draw() {
    if (trial) billingState = trial.status(storage.data);
    root.innerHTML = pages[route.view]();
    const recipeForm = root.querySelector('[data-form="recipe"]');
    const editedRecipe = recipeForm ? findRecipe(route.id) : null;
    recipePhotoEdit = recipeForm
      ? { form: recipeForm, recipe: editedRecipe, photo: editedRecipe?.photo, pending: false }
      : null;
    const storeForm = root.querySelector('[data-form="store"]');
    const editedStore = storeForm ? findStore(route.id) : null;
    storeImageEdit = storeForm
      ? { form: storeForm, images: { facade: editedStore?.facade, menu: editedStore?.menuBackground }, busy: false }
      : null;
    for (const item of document.querySelectorAll('[data-nav]')) {
      if (item.dataset.nav === currentTab()) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
    count.hidden = !orders().length;
    count.textContent = orders().length;
    const heading = root.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      document.title = heading.textContent.trim() + ' | Kazuya’s Diner' + (trial ? ' 試験版' : '');
    }
  }

  function pageTitle(title, actions = '', subtitle = '', photo = '') {
    return `<div class="page-heading"><div class="page-heading-main">${photo}<div><h1>${escape(title)}</h1>
      ${subtitle ? `<p class="muted">${escape(subtitle)}</p>` : ''}
      </div></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
  }

  function emptyNote(text, action = '') {
    return `<div class="empty"><p>${escape(text)}</p>${action}</div>`;
  }

  function unavailable(label, target) {
    return pageTitle(label) + emptyNote('保存済みの項目を選んでください。', link(target, '一覧に戻る'));
  }

  function townPage() {
    return `${pageTitle('わたしの食の街', link('plan', '店舗を増やす'))}
    <section aria-labelledby="shops-title">
      <h2 id="shops-title" class="sr-only">店舗一覧</h2>
      ${stores().length ? `<div class="shop-grid">${stores().map((store, index) => {
        const genre = genres[store.genre];
        return `<a class="shop-card" href="#store/${store.id}">
          <img src="${escape(store.facade ?? genre.image)}" alt="" width="640" height="500"${index === 0 ? ' fetchpriority="high"' : ' loading="lazy"'}>
          <div class="shop-copy">
            <p class="shop-genre">${genre.label}</p>
            <h3>${escape(store.name)}</h3>
            ${store.desc ? `<p class="shop-description">${escape(store.desc)}</p>` : ''}
          </div>
        </a>`;
      }).join('')}</div>` : emptyNote('お店を作ると、ここに外観が並びます。')}
    </section>`;
  }

  function dishPhoto(source, empty = false) {
    if (source) return `<img class="dish-photo" src="${escape(source)}" alt="" width="480" height="360" loading="lazy" decoding="async">`;
    return empty ? '<span class="dish-photo photo-empty" aria-hidden="true">写真未設定</span>' : '';
  }

  function recipeTile(recipe, context = '') {
    return `<a class="recipe-tile" href="#recipe/${recipe.id}${context ? '/' + context : ''}">
      ${dishPhoto(recipePhotoSource(recipe), true)}
      <span class="recipe-tile-copy"><strong>${escape(recipe.name)}</strong>
        <span>${escape(recipe.category === 'sauce' ? 'ソース' : '料理')}${recipe.minutes ? ' ・ ' + escape(recipe.minutes) : ''}</span>
      </span>
    </a>`;
  }

  function storePage() {
    const store = findStore(route.id);
    if (!store) return unavailable('店舗を表示できません', 'town');
    const genre = genres[store.genre];
    const menu = recipes().filter((recipe) => recipe.stores.includes(store.id));
    const groups = new Map();
    for (const recipe of menu) {
      const section = menuSection(recipe, store);
      if (!groups.has(section)) groups.set(section, []);
      groups.get(section).push(recipe);
    }
    const filters = ['', ...menuSections[store.genre], ...['sauce', 'unclassified'].filter((id) => groups.has(id))];
    const active = filters.includes(menuFilters.get(store.id)) ? menuFilters.get(store.id) : '';
    const shown = active ? [active] : filters.filter((id) => groups.has(id));
    const menuPaper = store.menuBackground
      ? ` class="menu-sheet has-generated-paper" style="--generated-paper: url('${escape(store.menuBackground)}')"`
      : ' class="menu-sheet"';
    return `${back('town', '街に戻る')}
      <section class="store-shell theme-${store.genre}">
        <div class="store-banner">
          <img src="${escape(store.facade ?? genre.image)}" alt="" width="640" height="500" fetchpriority="high">
          <div class="store-banner-copy"><p class="eyebrow">${genre.label}</p>
            <h1>${escape(store.name)}</h1>
            ${store.desc ? `<p>${escape(store.desc)}</p>` : ''}
          </div>
        </div>
        <div class="menu-stage">
          <div class="menu-filters" role="group" aria-label="料理カテゴリ">
            ${filters.map((id) => `<button type="button" data-action="filter-menu" data-id="${id}"
              aria-pressed="${id === active}">${menuSectionLabels[id] ?? 'すべて'}</button>`).join('')}
          </div>
          <section class="menu-book" aria-labelledby="menu-title">
            <div${menuPaper}>
              <header class="menu-masthead">
                <h2 id="menu-title"${store.genre === 'bistro' ? ' lang="en"' : ''}>${genre.menuTitle}</h2>
              </header>
              <div class="menu-body">
                ${shown.some((id) => groups.has(id)) ? `<div class="menu-groups${shown.length > 1 ? ' menu-grouped' : ''}">
                  ${shown.map((id) => `<section class="menu-group" aria-labelledby="section-${id}">
                    <h3 id="section-${id}">${menuSectionLabels[id]}</h3>
                    <ul class="menu-layout${groups.get(id).length > 1 ? ' menu-spread' : ''}">
                      ${groups.get(id).map((recipe) => `<li>${recipeTile(recipe, store.id)}</li>`).join('')}
                    </ul>
                  </section>`).join('')}</div>` : emptyNote(active
                    ? `「${menuSectionLabels[active]}」に登録された料理はありません。`
                    : 'このお店にはまだメニューがありません。料理を登録するか、レシピ帳から掲載先に選べます。')}
              </div>
            </div>
          </section>
          <div class="menu-actions actions">${link('store-form/' + store.id, '店舗を編集', 'quiet')}
          ${link('recipe-form/new/' + store.id, '料理を登録', 'primary')}</div>
        </div>
      </section>`;
  }

  function recipeResults() {
    const query = recipeSearch.trim().normalize('NFKC').toLocaleLowerCase('ja');
    const matching = recipes().filter((recipe) => {
      const isCategory = recipeFilter === 'all' || recipe.category === recipeFilter;
      const searchText = [recipe.name, ...recipe.ingredients.map((item) => item.name)]
        .join(' ').normalize('NFKC').toLocaleLowerCase('ja');
      return isCategory && searchText.includes(query);
    });
    if (!matching.length) return emptyNote(recipes().length ? '該当するレシピはありません。' : '最初のレシピを登録しましょう。');
    return `<div class="recipe-grid">${matching.map((recipe) => recipeTile(recipe)).join('')}</div>`;
  }

  function recipeBookPage() {
    return pageTitle('レシピ帳', link('recipe-form/new', 'レシピを作る', 'primary')) +
      `<div class="filters">
        <label for="recipe-search">検索<input type="search" id="recipe-search" value="${escape(recipeSearch)}" placeholder="料理名・材料名"></label>
        <label for="recipe-filter">種類<select id="recipe-filter">
          <option value="all"${selected(recipeFilter === 'all')}>すべて</option>
          <option value="main"${selected(recipeFilter === 'main')}>料理</option>
          <option value="sauce"${selected(recipeFilter === 'sauce')}>ソース</option>
        </select></label>
      </div>
      <div id="recipe-results">${recipeResults()}</div>`;
  }

  function materialList(recipe, listId) {
    if (!recipe.ingredients.length) return '<p class="muted">材料は未登録です。</p>';
    return `<ul class="materials" id="${listId}">${recipe.ingredients.map((item) => {
      const omitted = item.omitted || draft.excluded.has(item.id);
      return `<li class="material-row${omitted ? ' crossed' : ''}">
        <span class="material-name">${escape(item.name)}</span>
        <span class="material-qty">${escape(item.qty || '適量')}</span>
        ${item.omitted ? '<span class="muted row-status">レシピで取り消し済み</span>' :
          `<button type="button" class="mini" data-action="toggle-for-order" data-id="${item.id}"
            aria-label="${escape(item.name + (omitted ? 'を今回の材料に戻す' : 'を今回だけ省く'))}">${omitted ? '戻す' : '今回省く'}</button>`}
      </li>`;
    }).join('')}</ul>`;
  }

  function recipePage() {
    const entry = route.view === 'order-item' ? findOrder(route.id) : null;
    if (route.view === 'order-item' && !entry) return unavailable('オーダーを表示できません', 'order');
    const recipe = findRecipe(entry?.recipeId ?? route.id);
    if (!recipe) return unavailable('レシピを表示できません', 'recipes');
    const store = findStore(route.context);
    const sauces = recipes().filter((item) => item.category === 'sauce');
    const chosenSauce = findRecipe(draft.sauceId);
    const returning = entry ? back('order', 'オーダーに戻る') :
      (store ? back('store/' + store.id, 'お店のメニューに戻る') : back('recipes', 'レシピ帳に戻る'));

    return returning + pageTitle(entry ? 'オーダーを編集' : recipe.name,
      entry ? '' : link('recipe-form/' + recipe.id + (store ? '/' + store.id : ''), 'レシピを編集'),
      entry ? recipe.name : recipe.minutes, dishPhoto(recipePhotoSource(recipe))) +
      `<div class="detail-grid">
        <div class="stack">
          <section class="panel">
            <h2>材料</h2>
            ${materialList(recipe, 'main-ingredients')}
          </section>
          ${recipe.category === 'main' ? `<section class="panel" id="sauce-panel">
            <h2>ソース・ドレッシング</h2>
            <label for="sauce-choice">組み合わせるソース</label>
            <select id="sauce-choice">
              <option value="">ソースなし</option>
              ${sauces.map((sauce) => `<option value="${sauce.id}"${selected(sauce.id === draft.sauceId)}>${escape(sauce.name)}</option>`).join('')}
            </select>
            ${chosenSauce ? materialList(chosenSauce, 'sauce-ingredients') : ''}
            ${chosenSauce && (chosenSauce.steps || chosenSauce.notes) ? `<details class="sauce-steps"><summary>ソースの作り方・メモ</summary>
              ${chosenSauce.steps ? `<p class="multiline">${escape(chosenSauce.steps)}</p>` : ''}
              ${chosenSauce.notes ? `<p class="multiline muted">${escape(chosenSauce.notes)}</p>` : ''}</details>` : ''}
            ${!sauces.length ? '<p class="muted">レシピ帳でソースを登録すると選べます。</p>' : ''}
          </section>` : ''}
        </div>
        <div class="stack">
          <section class="panel method">
            <h2>作り方</h2>
            <p class="multiline${recipe.steps ? '' : ' muted'}">${escape(recipe.steps || '作り方は未登録です。')}</p>
            ${recipe.notes ? `<h3>自分用メモ</h3><p class="multiline muted">${escape(recipe.notes)}</p>` : ''}
          </section>
          <div class="detail-actions actions">
            ${button(entry ? 'update-order' : 'add-order', entry ? '変更を保存' : '今日のオーダーに追加', 'primary')}
            ${entry ? link('order', 'キャンセル', 'quiet') : ''}
          </div>
        </div>
      </div>`;
  }

  function ingredientEditor(item) {
    return `<div class="ingredient-editor${item.omitted ? ' is-omitted' : ''}" data-ingredient="${item.id}">
      <label>材料名<input name="ingredient-name" maxlength="${fields.title}" value="${escape(item.name)}" placeholder="例：醤油"></label>
      <label>分量<input name="ingredient-qty" maxlength="${fields.quantity}" value="${escape(item.qty)}" placeholder="例：1周"></label>
      <div class="actions">
        <button class="mini" type="button" data-action="omit-ingredient" aria-label="${item.omitted ? '材料を戻す' : '材料を取り消す'}">${item.omitted ? '戻す' : '取り消し'}</button>
        <button class="mini danger" type="button" data-action="delete-ingredient"${item.omitted ? '' : ' hidden'}>完全削除</button>
      </div>
    </div>`;
  }

  function recipeFormPage() {
    const recipe = findRecipe(route.id);
    if (route.id !== 'new' && !recipe) return unavailable('レシピを編集できません', 'recipes');
    const context = findStore(route.context);
    const target = recipe ? 'recipe/' + recipe.id + (context ? '/' + context.id : '') :
      (context ? 'store/' + context.id : 'recipes');
    const formStores = recipe?.stores ?? (context ? [context.id] : []);
    const startingSection = !recipe && context ? menuFilters.get(context.id) : '';
    const isSauce = recipe ? recipe.category === 'sauce' : startingSection === 'sauce';
    const items = recipe?.ingredients?.length ? recipe.ingredients : [blankIngredient()];
    const photoSource = recipe ? recipePhotoSource(recipe) : null;
    return back(target, '戻る') + pageTitle(recipe ? 'レシピを編集' : '新しいレシピ') +
      `<form data-form="recipe" class="edit-grid">
        <div class="stack">
          <section class="panel">
            <h2>レシピ情報</h2>
            <label>レシピ名<input name="name" required maxlength="${fields.title}" value="${escape(recipe?.name)}" placeholder="例：自家製ハンバーグ"></label>
            <div class="split">
              <label>種類<select name="category">
                <option value="main"${selected(!isSauce)}>料理</option>
                <option value="sauce"${selected(isSauce)}>ソース・ドレッシング</option>
              </select></label>
              <label>調理時間<input name="minutes" maxlength="${fields.title}" value="${escape(recipe?.minutes)}" placeholder="例：20分ほど"></label>
            </div>
            <div class="photo-editor">
              <div id="recipe-photo-preview">${dishPhoto(photoSource, true)}</div>
              <div class="photo-editor-controls">
                <label>料理の写真<input id="recipe-photo" type="file" accept="image/*"></label>
                <button class="mini" type="button" data-action="remove-photo"${photoSource ? '' : ' hidden'}>写真を外す</button>
                <p class="muted photo-status" role="status" id="recipe-photo-status"></p>
              </div>
            </div>
            <label>作り方<textarea name="steps" maxlength="${fields.long}" rows="5" placeholder="手順を自由に入力">${escape(recipe?.steps)}</textarea></label>
            <label>自分用メモ<textarea name="notes" maxlength="${fields.long}" rows="3">${escape(recipe?.notes)}</textarea></label>
          </section>
        </div>
        <div class="stack">
          <section class="panel">
            <h2>材料</h2>
            <p class="muted">「油を1周」「手のひら半分」など、普段の分量で記録できます。</p>
            <div id="ingredient-editor">${items.map(ingredientEditor).join('')}</div>
            ${button('add-ingredient', '材料を追加')}
          </section>
          <section class="panel">
            <fieldset><legend>メニューに載せるお店</legend>
              ${stores().length ? `<div class="store-checks">${stores().map((store) => {
                const listed = formStores.includes(store.id);
                const options = menuSections[store.genre];
                const current = recipe ? menuSection(recipe, store) : (store.id === context?.id ? startingSection : '');
                return `<div class="store-menu-choice">
                  <label class="check-label">
                    <input type="checkbox" name="store" value="${store.id}"${checked(listed)}>
                    ${escape(store.name)}
                  </label>
                  <label class="store-menu-category"${listed && !isSauce ? '' : ' hidden'}>
                    ${escape(store.name)}でのカテゴリ
                    <select name="menu-section-${store.id}"${listed && !isSauce ? '' : ' disabled'}>
                      <option value="unclassified">未分類</option>
                      ${options.map((id) => `<option value="${id}"${selected(id === current)}>${menuSectionLabels[id]}</option>`).join('')}
                    </select>
                  </label>
                </div>`;
              }).join('')}</div>` : '<p class="muted">お店を作ると、ここで掲載先を選べます。</p>'}
            </fieldset>
          </section>
        </div>
        <div class="form-actions actions">
          <button class="button primary" type="submit">レシピを保存</button>
          ${link(target, 'キャンセル', 'quiet')}
          ${recipe ? button('delete-recipe', 'レシピを削除', 'danger', recipe.id) : ''}
        </div>
      </form>`;
  }

  function storeImageTemplate(kind, genre) {
    if (kind === 'facade') return genres[genre].image;
    return 'assets/menu-textures/' + (genre === 'washoku' ? 'washi' : genre) + '.webp';
  }

  function storeImageEditor(kind, genre, image) {
    const isFacade = kind === 'facade';
    const title = isFacade ? 'お店の外観' : 'メニュー表の背景';
    return `<section class="panel facade-editor" data-image-editor="${kind}" aria-labelledby="${kind}-title">
      <h2 id="${kind}-title">${title}</h2>
      <figure class="facade-preview">
        <img data-image-preview src="${escape(image ?? storeImageTemplate(kind, genre))}" alt="${title}のプレビュー" width="640" height="500">
        <figcaption data-image-caption>${image ? '保存した画像' : 'ジャンルの既定画像'}</figcaption>
      </figure>
      <label>${isFacade ? '外観' : 'メニュー表'}の雰囲気<select data-image-mood>
        <option value="classic">定番</option>
        <option value="warm">あたたかい</option>
        <option value="modern">すっきり</option>
        <option value="vintage">レトロ</option>
      </select></label>
      <div class="actions">
        ${button('generate-store-image', isFacade ? 'AIで外観を生成' : 'AIでメニュー背景を生成')}
        <button class="button quiet" type="button" data-action="reset-store-image"${image ? '' : ' hidden'}>既定画像に戻す</button>
      </div>
      <label>${isFacade ? '外観' : 'メニュー背景'}の画像ファイルを選ぶ
        <input data-store-image-file type="file" accept="image/jpeg,image/png,image/webp">
      </label>
      <p class="muted image-status" data-image-status role="status"></p>
    </section>`;
  }

  function storeFormPage() {
    const store = findStore(route.id);
    if (route.id !== 'new' && !store) return unavailable('店舗を編集できません', 'town');
    if (route.id === 'new' && (!billingState?.premium || billingState.remaining < 1)) {
      const explanation = billingState?.premium ? '今月の追加枠は使い切りました。' :
        (billingState ? '新規店舗の追加はPremiumで使えます。' : '契約状況を確認しています。');
      return back('town', '街に戻る') + pageTitle('新しいお店') +
        emptyNote(explanation, link('plan', 'プラン・契約状況を見る'));
    }
    const target = store ? 'store/' + store.id : 'town';
    const genre = store?.genre ?? 'chinese';
    return back(target, '戻る') + pageTitle(store ? '店舗を編集' : '新しいお店') +
      `<form data-form="store" class="edit-grid">
        <div class="panel">
          <label>店名<input name="name" required maxlength="${fields.title}" value="${escape(store?.name)}" placeholder="例：夜更けの食堂"></label>
          <label>ジャンル<select name="genre" id="store-genre">
            ${Object.entries(genres).map(([value, info]) =>
              `<option value="${value}"${selected(value === genre)}>${info.label}</option>`).join('')}
          </select></label>
          <label>お店の紹介<textarea name="desc" rows="3" maxlength="${fields.short}" placeholder="例：手作り餃子と炒飯の店">${escape(store?.desc)}</textarea></label>
        </div>
        <div class="stack">
          <p class="muted facade-help">AI生成は外観とメニュー背景あわせて月2回までです。生成時にジャンルと雰囲気をOpenAIに送り、1枚ずつ作ります。メニューの文字はアプリで表示します。</p>
          ${storeImageEditor('facade', genre, store?.facade)}
          ${storeImageEditor('menu', genre, store?.menuBackground)}
        </div>
        <div class="form-actions actions">
          <button class="button primary" type="submit">店舗を保存</button>
          ${link(target, 'キャンセル', 'quiet')}
          ${store ? button('delete-store', '店舗を削除', 'danger', store.id) : ''}
        </div>
      </form>`;
  }

  function orderPage() {
    const list = orders();
    const ingredientCount = dinerModel.shopping(storage.data).length;
    return pageTitle('今日のオーダー', link('recipes', '料理を探す'), '料理とソースを組み合わせて献立を決める') +
      (list.length ? `<div class="detail-grid">
        <section class="panel" aria-labelledby="order-heading">
          <h2 id="order-heading">選んだ料理</h2>
          <ul class="order-list">${list.map((entry) => {
            const recipe = findRecipe(entry.recipeId);
            const sauce = findRecipe(entry.sauceId);
            return `<li>
              <div class="order-food">${dishPhoto(recipePhotoSource(recipe))}
                <div><strong>${escape(recipe.name)}</strong>
                  ${sauce ? `<p>＋ ${escape(sauce.name)}</p>` : ''}
                  ${entry.excluded.length ? `<p class="muted">今回省く材料 ${entry.excluded.length}件</p>` : ''}
                </div>
              </div>
              <div class="actions">${link('order-item/' + entry.id, '編集', 'quiet')}
                <button type="button" class="mini danger" data-action="remove-order" data-id="${entry.id}"
                  aria-label="${escape(recipe.name)}をオーダーから外す">外す</button></div>
            </li>`;
          }).join('')}</ul>
        </section>
        <aside class="panel order-summary">
          <h2>買い物メモ</h2>
          <p>オーダーした料理とソースの材料がまとまります。</p>
          <p class="summary-total">${ingredientCount}<span> 件の材料</span></p>
          ${link('shopping', '買い物メモを開く', 'primary')}
          <div class="clear-order">${button('clear-order', 'オーダーをすべて外す', 'quiet')}</div>
        </aside>
      </div>` : emptyNote('献立が空です。お店のメニューやレシピ帳から料理を追加できます。', link('town', '街へ行く')));
  }

  function planPage() {
    if (trial) {
      const remaining = billingState.remaining;
      return back('town', '街に戻る') + pageTitle('Premium 解放済み') +
        `<section class="panel plan-panel">
          <h2>店舗を増やす</h2>
          <p>今月あと <strong>${remaining}</strong> 店舗追加できます。</p>
          <div class="plan-controls">
            ${remaining ? link('store-form/new', '店舗を追加', 'primary') :
              '<p>今月の2枠を使いました。再度試すには、データ管理で試験データを初期状態に戻せます。</p>'}
            ${trial.hosted ? button('trial-logout', '試験版から退出', 'quiet') : ''}
          </div>
        </section>`;
    }
    const state = billingState;
    const available = state?.enabled;
    const testMode = state?.mode === 'test';
    let controls;
    if (!available) {
      controls = `<p class="muted">${escape(billingIssue || (state
        ? '決済サービスの設定後に利用できます。' : '契約状況を確認しています。'))}</p>
        ${billingIssue ? button('billing-refresh', 'もう一度確認') : ''}
        ${state ? '<a class="button secondary" href="./premium-test.html">Premium試験版を開く</a>' : ''}`;
    } else if (!state.signedIn) {
      controls = pendingEmail ? `<form data-form="billing-verify" class="plan-form">
        <p>${escape(pendingEmail)} に届いた確認コードを入力してください。</p>
        <label>確認コード<input name="code" inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6}" maxlength="6"></label>
        <div class="actions"><button class="button primary" type="submit">ログイン</button>
          ${button('billing-email', 'メールアドレスを変更', 'quiet')}</div>
      </form>` : `<form data-form="billing-code" class="plan-form">
        <label>メールアドレス<input name="email" type="email" autocomplete="email" maxlength="254" required></label>
        <button class="button primary" type="submit">確認コードを送る</button>
      </form>`;
    } else {
      controls = `<p class="plan-email">${escape(state.email)}</p>
        ${state.premium ? `<p>今月あと <strong>${state.remaining}</strong> 店舗追加できます。</p>` :
          (state.subscriptionPending ? '<p>契約の状態を契約管理でご確認ください。</p>' : '')}
        <div class="actions">
          ${state.premium ? (state.remaining > 0 ? link('store-form/new', '店舗を追加', 'primary') : '') :
            (state.subscriptionPending ? '' : button('billing-checkout', testMode ? 'テスト決済を開く' : '申込みへ進む', 'primary'))}
          ${state.manageable ? button('billing-portal', '契約管理') : ''}
          ${button('billing-refresh', '契約状況を更新', 'quiet')}
          ${button('billing-logout', 'ログアウト', 'quiet')}
        </div>`;
    }
    return back('town', '街に戻る') + pageTitle('店舗を増やす') +
      `<section class="panel plan-panel">
        <h2 lang="en">Premium</h2>
        <p class="plan-price"><strong>480円</strong><span>／月</span></p>
        <p>好きな店名とジャンルで、日本時間の毎月1日から月2店舗まで作れます。作った店舗は解約後も引き続き使えます。</p>
        ${testMode ? '<p class="notice plan-test">テスト決済モードです。実際の請求はありません。</p>' : ''}
        <div class="plan-controls">${controls}</div>
      </section>`;
  }

  function shoppingCount() {
    return shoppingItems.filter((item) => item.checked).length + ' / ' + shoppingItems.length + ' 件チェック済み';
  }

  function shoppingPage() {
    shoppingItems = dinerModel.shopping(storage.data);
    return pageTitle('買い物メモ', link('order', 'オーダーを見る'), '選んだ料理とソースの材料') +
      (shoppingItems.length ? `<section class="panel shopping-panel" aria-labelledby="shopping-heading">
        <div class="section-bar">
          <div><h2 id="shopping-heading">買うもの</h2><p class="muted" id="shopping-count" aria-live="polite">${shoppingCount()}</p></div>
          ${button('copy-shopping', 'メモをコピー', 'primary')}
        </div>
        <ul class="shopping-list">${shoppingItems.map((item, index) => `<li>
          <label class="shopping-row">
            <input type="checkbox" data-shopping="${index}"${checked(item.checked)}>
            <span>${escape(item.name)}</span><strong>${escape(item.qty || '適量')}</strong>
          </label>
        </li>`).join('')}</ul>
        <p class="muted shopping-hint">同じ材料名・単位の数値は合算します。「ひと回し」などの目分量は個別に表示します。</p>
      </section>` : emptyNote('買い物メモに表示する材料がありません。料理を選ぶか、レシピの材料を追加してください。'));
  }

  function dataPage() {
    return pageTitle('データ管理') +
      `<div class="narrow stack">
        <section class="panel">
          <h2>バックアップ</h2>
          <p>レシピ・店舗・オーダー・買い物のチェックは、このブラウザとURLに保存されます。機種やURLを変えるときはJSONを書き出し、移動先で読み込んでください。</p>
          <div class="actions settings-actions">${button('backup', 'JSONを書き出す', 'primary')}${button('restore', 'JSONを読み込む')}</div>
          <input id="backup-input" type="file" accept=".json,application/json" hidden>
        </section>
        <section class="panel">
          <h2>サンプルデータ</h2>
          <p>初期状態に戻すと、現在のレシピ・店舗・オーダーがサンプルに置き換わります。</p>
          <div class="settings-actions">${button('reset', '初期データに戻す', 'danger')}</div>
        </section>
      </div>`;
  }

  const pages = {
    town: townPage, store: storePage, recipes: recipeBookPage, recipe: recipePage,
    'order-item': recipePage, 'recipe-form': recipeFormPage, 'store-form': storeFormPage,
    order: orderPage, shopping: shoppingPage, data: dataPage, plan: planPage,
  };

  function showDialog(title, body, acceptLabel, accept) {
    if (dialog.open) return;
    focusBeforeDialog = document.activeElement;
    dialog.innerHTML = `<form method="dialog">
      <h2 id="dialog-title">${escape(title)}</h2>
      ${body}
      <div class="actions">
        <button class="button secondary" value="cancel" autofocus>${accept ? 'キャンセル' : '閉じる'}</button>
        ${accept ? `<button class="button primary" value="accept">${escape(acceptLabel)}</button>` : ''}
      </div>
    </form>`;
    dialog.showModal();
    dialog.addEventListener('close', () => {
      if (dialog.returnValue === 'accept') accept?.();
      if (focusBeforeDialog?.isConnected) focusBeforeDialog.focus();
    }, { once: true });
    dialog.returnValue = 'cancel';
  }

  function confirmChange(title, description, label, action) {
    showDialog(title, `<p>${escape(description)}</p>`, label, action);
  }

  async function copyShopping() {
    const text = shoppingItems.map((item) =>
      `${item.checked ? '✓' : '□'} ${item.name}　${item.qty || '適量'}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      message('買い物メモをコピーしました。');
    } catch {
      showDialog('買い物メモをコピー', `<label>メモを選んでコピー<textarea id="copy-text" readonly rows="8">${escape(text)}</textarea></label>`);
      const copyField = document.getElementById('copy-text');
      copyField.focus();
      copyField.select();
    }
  }

  function exportBackup() {
    const payload = trial ? { format: trial.backupFormat, data: storage.data } : storage.data;
    const json = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(json);
    const download = document.createElement('a');
    download.href = url;
    download.download = trial ? 'kazuyas-diner-premium-trial-backup.json' : 'kazuyas-diner-backup.json';
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    message('バックアップを書き出しました。');
  }

  async function importBackup(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    let incoming;
    try {
      const payload = JSON.parse(await file.text());
      incoming = dinerModel.normalize(trial && payload?.format === trial.backupFormat ? payload.data : payload);
    } catch {
      message('読み込めませんでした。Kazuya’s DinerのバックアップJSONを選んでください。');
      return;
    }
    if (!input.isConnected) return;
    confirmChange('バックアップを復元', `現在のデータを、${incoming.stores.length}店舗・${incoming.recipes.length}件のレシピを含むバックアップで置き換えます。`,
      '置き換えて復元', () => {
        if (commit(incoming, { recover: true })) {
          go('town');
          message('バックアップを復元しました。');
        }
      });
  }

  function selectSauce(id) {
    const previous = findRecipe(draft.sauceId);
    for (const item of previous?.ingredients ?? []) draft.excluded.delete(item.id);
    draft.sauceId = id;
    draw();
    document.getElementById('sauce-choice')?.focus({ preventScroll: true });
  }

  function toggleToday(trigger) {
    const id = trigger.dataset.id;
    if (draft.excluded.has(id)) draft.excluded.delete(id);
    else draft.excluded.add(id);
    draw();
    root.querySelector(`[data-action="toggle-for-order"][data-id="${id}"]`)?.focus({ preventScroll: true });
  }

  function saveOrder(update) {
    const previous = update ? findOrder(route.id) : null;
    const recipe = findRecipe(previous?.recipeId ?? route.id);
    if (!recipe || (update && !previous)) return;
    const entry = { id: previous?.id ?? dinerModel.newId(), recipeId: recipe.id,
      sauceId: draft.sauceId, excluded: [...draft.excluded] };
    const next = update ? orders().map((item) => item.id === entry.id ? entry : item) : [...orders(), entry];
    if (!commit({ ...storage.data, order: next })) return;
    if (update) go('order');
    else {
      draft.excluded.clear();
      draft.sauceId = '';
      draw();
      root.querySelector('[data-action="add-order"]')?.focus({ preventScroll: true });
    }
    message(update ? 'オーダーを更新しました。' : '今日のオーダーに追加しました。');
  }

  function removeOrder(id) {
    if (commit({ ...storage.data, order: orders().filter((entry) => entry.id !== id) })) {
      draw();
      root.querySelector('h1')?.focus({ preventScroll: true });
      message('料理をオーダーから外しました。');
    }
  }

  function changeShopping(input) {
    const item = shoppingItems[Number(input.dataset.shopping)];
    if (!item) return;
    const state = { ...storage.data, checked: { ...storage.data.checked, [item.key]: input.checked } };
    if (!commit(state)) {
      input.checked = item.checked;
      return;
    }
    shoppingItems = dinerModel.shopping(storage.data);
    document.getElementById('shopping-count').textContent = shoppingCount();
  }

  async function preparePhoto(file, maxLength = maxPhotoLength) {
    if (file.size > 30 * 1024 * 1024) throw new Error('30 MB以下の写真を選んでください。');
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      try {
        await image.decode();
      } catch {
        throw new Error('写真を読み込めませんでした。JPEG・PNG・WebPでお試しください。');
      }
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      if (!context) throw new Error('このブラウザで写真を変換できませんでした。');
      for (const [limit, quality] of [[720, 0.83], [560, 0.72], [400, 0.62], [320, 0.52]]) {
        const ratio = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
        canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const photo = canvas.toDataURL('image/jpeg', quality);
        if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= maxLength) return photo;
      }
      throw new Error('この写真を保存できる大きさに変換できませんでした。');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function updatePhotoEditor(edit, status) {
    const source = edit.photo === undefined && edit.recipe ? recipePhotoSource(edit.recipe) : edit.photo;
    edit.form.querySelector('#recipe-photo-preview').innerHTML = dishPhoto(source, true);
    const remove = edit.form.querySelector('[data-action="remove-photo"]');
    remove.hidden = !source;
    remove.disabled = edit.pending;
    edit.form.querySelector('#recipe-photo').disabled = edit.pending;
    edit.form.querySelector('[type="submit"]').disabled = edit.pending;
    edit.form.querySelector('#recipe-photo-status').textContent = status;
  }

  async function selectRecipePhoto(input) {
    const file = input.files[0];
    input.value = '';
    const edit = recipePhotoEdit;
    if (!file || !edit || edit.pending) return;
    edit.pending = true;
    updatePhotoEditor(edit, '写真を読み込んでいます。');
    let status;
    try {
      edit.photo = await preparePhoto(file);
      status = 'レシピを保存すると写真が反映されます。';
    } catch (error) {
      status = error.message;
    } finally {
      edit.pending = false;
      if (recipePhotoEdit === edit) updatePhotoEditor(edit, status);
    }
  }

  function removeRecipePhoto() {
    if (!recipePhotoEdit || recipePhotoEdit.pending) return;
    recipePhotoEdit.photo = null;
    updatePhotoEditor(recipePhotoEdit, 'レシピを保存すると写真が外れます。');
    recipePhotoEdit.form.querySelector('#recipe-photo').focus();
  }

  function saveRecipe(form) {
    if (recipePhotoEdit?.pending) return;
    const values = new FormData(form);
    const name = String(values.get('name')).trim();
    const nameInput = form.elements.namedItem('name');
    if (!name) {
      nameInput.setCustomValidity('レシピ名を入力してください。');
      nameInput.reportValidity();
      return;
    }
    const ingredients = [];
    for (const row of form.querySelectorAll('[data-ingredient]')) {
      const ingredientInput = row.querySelector('[name="ingredient-name"]');
      const ingredientName = ingredientInput.value.trim();
      const qty = row.querySelector('[name="ingredient-qty"]').value.trim();
      if (!ingredientName && qty) {
        ingredientInput.setCustomValidity('分量を入力した材料に名前を付けてください。');
        ingredientInput.reportValidity();
        return;
      }
      if (ingredientName) ingredients.push({
        id: row.dataset.ingredient, name: ingredientName, qty, omitted: row.classList.contains('is-omitted'),
      });
    }
    const previous = findRecipe(route.id);
    const listed = values.getAll('store');
    const recipe = {
      id: previous?.id ?? dinerModel.newId(), name, category: String(values.get('category')),
      emoji: previous?.emoji ?? '', minutes: String(values.get('minutes')).trim(),
      photo: recipePhotoEdit?.photo,
      steps: String(values.get('steps')).trim(), notes: String(values.get('notes')).trim(),
      stores: listed, ingredients,
      menuSections: Object.fromEntries(listed.flatMap((storeId) => {
        const section = values.get('menu-section-' + storeId);
        return section === null ? [] : [[storeId, section]];
      })),
    };
    const next = previous ? recipes().map((item) => item.id === recipe.id ? recipe : item) : [...recipes(), recipe];
    if (commit({ ...storage.data, recipes: next })) {
      go('recipe/' + recipe.id + (findStore(route.context) ? '/' + route.context : ''));
      message('レシピを保存しました。');
    }
  }

  async function billingRequest(action, fields = {}) {
    if (trial) throw new Error('Premium試験版では支払いサービスに接続しません。');
    if (!['https:', 'http:'].includes(location.protocol)) {
      if (action === 'status') return { enabled: false };
      throw new Error('契約機能は配信先のWebアプリからご利用ください。');
    }
    let response;
    try {
      response = await fetch('/api/billing', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, ...fields }), redirect: 'error',
      });
    } catch {
      throw new Error('契約サービスに接続できませんでした。');
    }
    const type = response.headers.get('content-type') || '';
    if (!type.includes('application/json')) {
      if (action === 'status' && [404, 405, 501].includes(response.status)) return { enabled: false };
      throw new Error('契約サービスの応答を確認できませんでした。');
    }
    const data = await response.json();
    if (!response.ok && !(action === 'status' && data.enabled === false)) {
      throw new Error(data.error || '契約サービスの操作に失敗しました。');
    }
    return data;
  }

  function updateStoreImages(edit, kind, status) {
    if (storeImageEdit !== edit || !edit.form.isConnected) return;
    const form = edit.form;
    for (const panel of form.querySelectorAll('[data-image-editor]')) {
      const target = panel.dataset.imageEditor;
      const image = edit.images[target];
      panel.querySelector('[data-image-preview]').src = image ?? storeImageTemplate(target, form.elements.genre.value);
      panel.querySelector('[data-image-caption]').textContent = image ? '選択中の画像' : 'ジャンルの既定画像';
      panel.querySelector('[data-action="reset-store-image"]').hidden = !image;
      for (const control of panel.querySelectorAll('button, input, select')) control.disabled = edit.busy;
      if (target === kind && status !== undefined) panel.querySelector('[data-image-status]').textContent = status;
    }
    form.elements.genre.disabled = edit.busy;
    form.querySelector('[type="submit"]').disabled = edit.busy;
  }

  async function chooseStoreImage(kind, getPhoto, waiting) {
    const edit = storeImageEdit;
    if (!edit || edit.busy) return;
    edit.busy = true;
    updateStoreImages(edit, kind, waiting);
    let status;
    try {
      edit.images[kind] = await getPhoto();
      status = 'この画像を使うには「店舗を保存」を押してください。';
    } catch (error) {
      status = error.message;
    } finally {
      edit.busy = false;
      updateStoreImages(edit, kind, status);
    }
  }

  async function requestStoreImage(kind, details) {
    if (!trial) return billingRequest(kind === 'menu' ? 'generate-menu-background' : 'generate-storefront', details);
    if (trial.hosted) return trial.request('generate', { kind, ...details });
    const setup = '試験版でAI生成を使うには、READMEの手順で画像生成サーバーを起動してください。';
    if (!['http:', 'https:'].includes(location.protocol)) throw new Error(setup);
    const response = await fetch('/api/restaurant-image', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind, ...details }), redirect: 'error',
    }).catch(() => null);
    if (!response?.headers.get('content-type')?.includes('application/json')) throw new Error(setup);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || '画像を生成できませんでした。');
    return result;
  }

  function generateStoreImage(trigger) {
    const panel = trigger.closest('[data-image-editor]');
    const kind = panel.dataset.imageEditor;
    const details = { genre: trigger.form.elements.genre.value, mood: panel.querySelector('[data-image-mood]').value };
    return chooseStoreImage(kind, async () => {
      const { photo } = await requestStoreImage(kind, details);
      if (typeof photo !== 'string' || !photo.startsWith('data:image/jpeg;base64,')) {
        throw new Error('生成した画像を読み込めませんでした。');
      }
      return preparePhoto(await (await fetch(photo)).blob(), maxFacadeLength);
    }, '画像を生成しています。1〜2分ほどかかる場合があります。');
  }

  function selectStoreImage(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    const kind = input.closest('[data-image-editor]').dataset.imageEditor;
    return chooseStoreImage(kind, () => preparePhoto(file, maxFacadeLength), '画像を読み込んでいます。');
  }

  function syncPremiumStores(remoteStores) {
    const known = new Set([...storage.data.premiumStoreIds, ...stores().map((store) => store.id)]);
    const additions = remoteStores.filter((store) => /^[0-9a-f]{24}$/.test(store.id) &&
      Object.hasOwn(genres, store.genre) && !known.has(store.id));
    if (!additions.length) return true;
    return commit({
      ...storage.data, stores: [...stores(), ...additions],
      premiumStoreIds: [...storage.data.premiumStoreIds, ...additions.map((store) => store.id)],
    });
  }

  async function refreshBilling() {
    const expected = route;
    const check = ++billingCheck;
    try {
      const result = await billingRequest('status');
      if (route !== expected || check !== billingCheck) return;
      billingState = result;
      billingIssue = '';
      syncPremiumStores(result.stores || []);
    } catch (error) {
      if (route !== expected || check !== billingCheck) return;
      billingState = { enabled: false };
      billingIssue = error.message;
    }
    draw();
  }

  async function submitPlan(form) {
    const submit = form.querySelector('[type="submit"]');
    if (submit.disabled) return;
    submit.disabled = true;
    const data = new FormData(form);
    try {
      if (form.dataset.form === 'billing-code') {
        const email = String(data.get('email')).trim();
        await billingRequest('send-code', { email });
        if (!form.isConnected) return;
        pendingEmail = email;
        draw();
        root.querySelector('[name="code"]')?.focus();
      } else {
        await billingRequest('verify-code', { email: pendingEmail, code: String(data.get('code')).trim() });
        pendingEmail = '';
        if (route.view === 'plan') await refreshBilling();
      }
    } catch (error) {
      message(error.message);
    } finally {
      submit.disabled = false;
    }
  }

  async function openBillingPage(action, trigger) {
    if (trigger.disabled) return;
    trigger.disabled = true;
    try {
      const result = await billingRequest(action);
      const url = new URL(result.url);
      const host = action === 'checkout' ? 'checkout.stripe.com' : 'billing.stripe.com';
      if (url.protocol !== 'https:' || url.hostname !== host || url.username || url.password) {
        throw new Error('決済ページのURLを確認できませんでした。');
      }
      if (trigger.isConnected) location.assign(url.href);
    } catch (error) {
      message(error.message);
    } finally {
      trigger.disabled = false;
    }
  }

  async function logoutBilling(trigger) {
    if (trigger.disabled) return;
    trigger.disabled = true;
    try {
      await billingRequest('logout');
      billingState = undefined;
      pendingEmail = '';
      if (route.view === 'plan') await refreshBilling();
    } catch (error) {
      message(error.message);
    } finally {
      trigger.disabled = false;
    }
  }

  async function saveStore(form) {
    if (storeImageEdit?.busy) return;
    const values = new FormData(form);
    const name = String(values.get('name')).trim();
    if (!name) {
      const input = form.elements.namedItem('name');
      input.setCustomValidity('店名を入力してください。');
      input.reportValidity();
      return;
    }
    const previous = findStore(route.id);
    const store = {
      id: previous?.id, name,
      genre: String(values.get('genre')), desc: String(values.get('desc')).trim(),
      facade: storeImageEdit.images.facade,
      menuBackground: storeImageEdit.images.menu,
    };
    if (previous) {
      const next = stores().map((item) => item.id === store.id ? store : item);
      if (commit({ ...storage.data, stores: next })) {
        go('store/' + store.id);
        message('店舗を保存しました。');
      }
      return;
    }
    if (trial && route.id === 'new') {
      if (!Object.hasOwn(genres, store.genre)) {
        message('ジャンルを選んでください。');
        return;
      }
      try {
        nextStoreRequest ??= dinerModel.newId();
        const created = { ...store, id: nextStoreRequest };
        if (stores().some((item) => item.id === created.id)) return;
        if (commit(trial.createStore(storage.data, created))) {
          go('store/' + created.id);
          message('試験用の店舗を追加しました。');
        }
      } catch (error) {
        message(error.message);
      }
      return;
    }
    if (route.id !== 'new' || !billingState?.premium || billingState.remaining < 1) return;
    const edit = storeImageEdit;
    edit.busy = true;
    updateStoreImages(edit);
    nextStoreRequest ??= dinerModel.newId();
    try {
      const result = await billingRequest('create-store', {
        name: store.name, genre: store.genre, desc: store.desc, requestId: nextStoreRequest,
      });
      if (!syncPremiumStores([{ ...result.store, facade: store.facade, menuBackground: store.menuBackground }])) {
        message('店舗は追加済みですが、このブラウザへの保存に失敗しました。もう一度保存できます。');
      } else {
        if (billingState?.premium) billingState.remaining = result.remaining;
        if (form.isConnected) {
          go('store/' + result.store.id);
          message('店舗を追加しました。');
        }
      }
    } catch (error) {
      message(error.message);
    } finally {
      edit.busy = false;
      updateStoreImages(edit);
    }
  }

  function deleteRecipe(id) {
    const recipe = findRecipe(id);
    if (!recipe) return;
    confirmChange('レシピを削除', `「${recipe.name}」をレシピ帳、メニュー、現在のオーダーから削除します。`,
      '削除する', () => {
        if (commit({ ...storage.data, recipes: recipes().filter((item) => item.id !== id) })) {
          go(findStore(route.context) ? 'store/' + route.context : 'recipes');
          message('レシピを削除しました。');
        }
      });
  }

  function deleteStore(id) {
    const store = findStore(id);
    if (!store) return;
    confirmChange('店舗を削除', `「${store.name}」を街から削除します。掲載していた料理はレシピ帳から引き続き使えます。`,
      '削除する', () => {
        const next = recipes().map((recipe) =>
          ({ ...recipe, stores: recipe.stores.filter((storeId) => storeId !== id) }));
        if (commit({ ...storage.data, stores: stores().filter((item) => item.id !== id), recipes: next })) {
          go('town');
          message('店舗を削除しました。');
        }
      });
  }

  const actions = {
    'filter-menu': (trigger) => {
      menuFilters.set(route.id, trigger.dataset.id);
      draw();
      root.querySelector('.menu-filters [aria-pressed="true"]')?.focus({ preventScroll: true });
    },
    'billing-refresh': refreshBilling,
    'billing-checkout': (trigger) => openBillingPage('checkout', trigger),
    'billing-portal': (trigger) => openBillingPage('portal', trigger),
    'billing-logout': logoutBilling,
    'billing-email': () => {
      pendingEmail = '';
      draw();
      root.querySelector('[name="email"]')?.focus();
    },
    'toggle-for-order': toggleToday,
    'add-order': () => saveOrder(false),
    'update-order': () => saveOrder(true),
    'remove-order': (trigger) => removeOrder(trigger.dataset.id),
    'clear-order': () => confirmChange('オーダーを空にする', 'すべての料理を外すと、買い物メモも空になります。', 'すべて外す', () => {
      if (commit({ ...storage.data, order: [] })) {
        draw();
        root.querySelector('h1')?.focus();
        message('オーダーを空にしました。');
      }
    }),
    'copy-shopping': copyShopping,
    'remove-photo': removeRecipePhoto,
    'trial-logout': async (trigger) => {
      trigger.disabled = true;
      try {
        await trial.request('logout');
        location.assign('./premium-test.html');
      } catch (error) {
        message(error.message);
      } finally {
        trigger.disabled = false;
      }
    },
    'generate-store-image': generateStoreImage,
    'reset-store-image': (trigger) => {
      const kind = trigger.closest('[data-image-editor]').dataset.imageEditor;
      storeImageEdit.images[kind] = undefined;
      updateStoreImages(storeImageEdit, kind, '既定画像を選択しました。');
    },
    'add-ingredient': () => {
      const editor = document.getElementById('ingredient-editor');
      editor.insertAdjacentHTML('beforeend', ingredientEditor(blankIngredient()));
      editor.lastElementChild.querySelector('input').focus();
    },
    'omit-ingredient': (trigger) => {
      const row = trigger.closest('[data-ingredient]');
      const omitted = row.classList.toggle('is-omitted');
      trigger.textContent = omitted ? '戻す' : '取り消し';
      trigger.setAttribute('aria-label', omitted ? '材料を戻す' : '材料を取り消す');
      row.querySelector('[data-action="delete-ingredient"]').hidden = !omitted;
    },
    'delete-ingredient': (trigger) => {
      const row = trigger.closest('[data-ingredient]');
      if (!row.classList.contains('is-omitted')) return;
      const adjacent = row.nextElementSibling ?? row.previousElementSibling;
      row.remove();
      (adjacent?.querySelector('input') ?? root.querySelector('[data-action="add-ingredient"]'))?.focus();
    },
    'delete-recipe': (trigger) => deleteRecipe(trigger.dataset.id),
    'delete-store': (trigger) => deleteStore(trigger.dataset.id),
    backup: exportBackup,
    restore: () => document.getElementById('backup-input').click(),
    reset: () => confirmChange('初期データに戻す', '現在のデータをサンプル店舗・レシピに置き換えます。', '初期状態に戻す', () => {
      if (commit(dinerModel.initial(), { recover: true })) {
        go('town');
        message('初期データに戻しました。');
      }
    }),
  };

  root.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-action]');
    if (trigger) actions[trigger.dataset.action]?.(trigger);
  });

  root.addEventListener('input', (event) => {
    const input = event.target;
    if (input instanceof HTMLInputElement) input.setCustomValidity('');
    if (input.name === 'ingredient-qty') {
      input.closest('[data-ingredient]').querySelector('[name="ingredient-name"]').setCustomValidity('');
    }
    if (input.id === 'recipe-search') {
      recipeSearch = input.value;
      document.getElementById('recipe-results').innerHTML = recipeResults();
    }
  });

  root.addEventListener('change', (event) => {
    const input = event.target;
    if (input.id === 'sauce-choice') selectSauce(input.value);
    else if (input.id === 'backup-input') importBackup(input);
    else if (input.id === 'recipe-photo') selectRecipePhoto(input);
    else if (input.hasAttribute('data-store-image-file')) selectStoreImage(input);
    else if (input.name === 'store' || input.name === 'category') {
      const form = input.form;
      const isSauce = form.elements.category.value === 'sauce';
      for (const choice of form.querySelectorAll('.store-menu-choice')) {
        const enabled = !isSauce && choice.querySelector('input').checked;
        choice.querySelector('.store-menu-category').hidden = !enabled;
        choice.querySelector('select').disabled = !enabled;
      }
    }
    else if (input.id === 'store-genre') updateStoreImages(storeImageEdit);
    else if (input.id === 'recipe-filter') {
      recipeFilter = input.value;
      document.getElementById('recipe-results').innerHTML = recipeResults();
    } else if (input.dataset.shopping !== undefined) changeShopping(input);
  });

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.dataset.form === 'recipe') saveRecipe(event.target);
    else if (event.target.dataset.form === 'store') saveStore(event.target);
    else if (['billing-code', 'billing-verify'].includes(event.target.dataset.form)) submitPlan(event.target);
  });

  window.addEventListener('hashchange', () => syncRoute(true));
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== dinerModel.key) return;
    if (['recipe-form', 'store-form', 'recipe', 'order-item'].includes(route.view) || dialog.open) {
      message('別のタブで更新されました。編集を続ける前に再読み込みしてください。');
      return;
    }
    storage = dinerModel.openStorage();
    updateNotice();
    syncRoute();
  });
  updateNotice();
  syncRoute();
})();
