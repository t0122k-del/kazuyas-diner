'use strict';

(() => {
  const { genres, fields } = dinerModel;
  const root = document.getElementById('app');
  const notice = document.getElementById('notice');
  const dialog = document.getElementById('dialog');
  const toast = document.getElementById('toast');
  const count = document.getElementById('order-count');

  let storage = dinerModel.openStorage();
  let route;
  let draft;
  let recipeSearch = '';
  let recipeFilter = 'all';
  let toastTimer;
  let shoppingItems = [];
  let focusBeforeDialog;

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
    } catch {
      message('データを保存できませんでした。ブラウザの空き容量や設定をご確認ください。');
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
    return { view: Object.hasOwn(pages, view) ? view : 'town', id, context };
  }

  function syncRoute(focus = false) {
    if (location.hash === '#main-content' && route) {
      document.getElementById('main-content').focus();
      return;
    }
    route = parseRoute();
    const entry = route.view === 'order-item' ? findOrder(route.id) : null;
    draft = { sauceId: entry?.sauceId ?? '', excluded: new Set(entry?.excluded ?? []) };
    draw();
    if (focus) {
      const heading = root.querySelector('h1');
      heading?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function currentTab() {
    if (['town', 'store', 'store-form'].includes(route.view)) return 'town';
    if (route.view === 'recipe' && findStore(route.context)) return 'town';
    if (route.view === 'order-item') return 'order';
    if (['recipe', 'recipe-form'].includes(route.view)) return 'recipes';
    return route.view;
  }

  function draw() {
    root.innerHTML = pages[route.view]();
    for (const item of document.querySelectorAll('[data-nav]')) {
      if (item.dataset.nav === currentTab()) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
    count.hidden = !orders().length;
    count.textContent = orders().length;
    const heading = root.querySelector('h1');
    if (heading) {
      heading.tabIndex = -1;
      document.title = heading.textContent.trim() + ' | Kazuya’s Diner';
    }
  }

  function pageTitle(title, actions = '', subtitle = '') {
    return `<div class="page-heading"><div><h1>${escape(title)}</h1>
      ${subtitle ? `<p class="muted">${escape(subtitle)}</p>` : ''}
      </div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
  }

  function emptyNote(text, action = '') {
    return `<div class="empty"><p>${escape(text)}</p>${action}</div>`;
  }

  function unavailable(label, target) {
    return pageTitle(label) + emptyNote('保存済みの項目を選んでください。', link(target, '一覧に戻る'));
  }

  function townPage() {
    return `<section class="hero">
      <div class="hero-copy">
        <p class="eyebrow">わたしの食の街</p>
        <h1>今日は、<br>どのお店へ？</h1>
        <p>外観を見てお店を選ぶ。気になる料理を今日のオーダーへ。</p>
      </div>
      <img class="hero-image" src="assets/street.webp" alt="夕暮れに並ぶ町中華とビストロ" width="1200" height="800" fetchpriority="high">
    </section>
    <section aria-labelledby="shops-title">
      <div class="section-bar">
        <h2 id="shops-title">わたしのお店</h2>${link('store-form/new', 'お店を作る')}
      </div>
      ${stores().length ? `<div class="shop-grid">${stores().map((store) => {
        const genre = genres[store.genre];
        return `<a class="shop-card shop-${store.genre}" href="#store/${store.id}">
          <img src="${genre.image}" alt="" width="640" height="500" loading="lazy">
          <div class="shop-copy">
            <p class="shop-genre">${genre.label}</p>
            <h3>${escape(store.name)}</h3>
            ${store.desc ? `<p class="shop-description">${escape(store.desc)}</p>` : ''}
          </div>
        </a>`;
      }).join('')}</div>` : emptyNote('お店を作ると、ここに外観が並びます。')}
    </section>`;
  }

  function recipeTile(recipe, context = '') {
    return `<a class="recipe-tile" href="#recipe/${recipe.id}${context ? '/' + context : ''}">
      <span class="recipe-mark" aria-hidden="true">${escape(recipe.emoji || (recipe.category === 'sauce' ? '🥣' : '🍽️'))}</span>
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
    return `${back('town', '街に戻る')}
      <section class="store-shell theme-${store.genre}">
        <div class="store-banner">
          <img src="${genre.image}" alt="" width="640" height="500" fetchpriority="high">
          <div class="store-banner-copy"><p class="eyebrow">${genre.label}</p>
            <h1>${escape(store.name)}</h1>
            ${store.desc ? `<p>${escape(store.desc)}</p>` : ''}
          </div>
        </div>
        <div class="menu-book">
          <div class="section-bar">
            <h2>${store.genre === 'chinese' || store.genre === 'washoku' ? 'お品書き' : 'メニュー'}</h2>
            <div class="actions">${link('store-form/' + store.id, '店舗を編集', 'quiet')}
            ${link('recipe-form/new/' + store.id, '料理を登録', 'primary')}</div>
          </div>
          ${menu.length ? `<div class="recipe-grid">${menu.map((recipe) => recipeTile(recipe, store.id)).join('')}</div>` :
            emptyNote('このお店にはまだメニューがありません。料理を登録するか、レシピ帳から掲載先に選べます。')}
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
      entry ? recipe.name : recipe.minutes) +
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
    const items = recipe?.ingredients?.length ? recipe.ingredients : [blankIngredient()];
    return back(target, '戻る') + pageTitle(recipe ? 'レシピを編集' : '新しいレシピ') +
      `<form data-form="recipe" class="edit-grid">
        <div class="stack">
          <section class="panel">
            <h2>レシピ情報</h2>
            <label>レシピ名<input name="name" required maxlength="${fields.title}" value="${escape(recipe?.name)}" placeholder="例：自家製ハンバーグ"></label>
            <div class="split">
              <label>種類<select name="category">
                <option value="main"${selected(recipe?.category !== 'sauce')}>料理</option>
                <option value="sauce"${selected(recipe?.category === 'sauce')}>ソース・ドレッシング</option>
              </select></label>
              <label>調理時間<input name="minutes" maxlength="${fields.title}" value="${escape(recipe?.minutes)}" placeholder="例：20分ほど"></label>
            </div>
            <label>表示アイコン<input name="emoji" maxlength="32" value="${escape(recipe?.emoji)}" placeholder="例：🍳"></label>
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
              ${stores().length ? `<div class="store-checks">${stores().map((store) => `<label class="check-label">
                <input type="checkbox" name="store" value="${store.id}"${checked(formStores.includes(store.id))}>
                ${escape(store.name)}</label>`).join('')}</div>` : '<p class="muted">お店を作ると、ここで掲載先を選べます。</p>'}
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

  function storeFormPage() {
    const store = findStore(route.id);
    if (route.id !== 'new' && !store) return unavailable('店舗を編集できません', 'town');
    const target = store ? 'store/' + store.id : 'town';
    const genre = genres[store?.genre ?? 'chinese'];
    return back(target, '戻る') + pageTitle(store ? '店舗を編集' : '新しいお店') +
      `<form data-form="store" class="edit-grid">
        <div class="panel">
          <label>店名<input name="name" required maxlength="${fields.title}" value="${escape(store?.name)}" placeholder="例：夜更けの食堂"></label>
          <label>ジャンル<select name="genre" id="store-genre">
            ${Object.entries(genres).map(([value, info]) =>
              `<option value="${value}"${selected(value === (store?.genre ?? 'chinese'))}>${info.label}</option>`).join('')}
          </select></label>
          <label>お店の紹介<textarea name="desc" rows="3" maxlength="${fields.short}" placeholder="例：手作り餃子と炒飯の店">${escape(store?.desc)}</textarea></label>
        </div>
        <figure class="facade-preview"><img id="store-preview" src="${genre.image}" alt="" width="640" height="500">
          <figcaption>ジャンルに合わせた外観</figcaption></figure>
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
              <div class="order-food"><strong>${escape(recipe.name)}</strong>
                ${sauce ? `<p>＋ ${escape(sauce.name)}</p>` : ''}
                ${entry.excluded.length ? `<p class="muted">今回省く材料 ${entry.excluded.length}件</p>` : ''}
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
    order: orderPage, shopping: shoppingPage, data: dataPage,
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
    const json = new Blob([JSON.stringify(storage.data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(json);
    const download = document.createElement('a');
    download.href = url;
    download.download = 'kazuyas-diner-backup.json';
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
      incoming = dinerModel.normalize(JSON.parse(await file.text()));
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

  function saveRecipe(form) {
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
    const recipe = {
      id: previous?.id ?? dinerModel.newId(), name, category: String(values.get('category')),
      emoji: String(values.get('emoji')).trim(), minutes: String(values.get('minutes')).trim(),
      steps: String(values.get('steps')).trim(), notes: String(values.get('notes')).trim(),
      stores: values.getAll('store'), ingredients,
    };
    const next = previous ? recipes().map((item) => item.id === recipe.id ? recipe : item) : [...recipes(), recipe];
    if (commit({ ...storage.data, recipes: next })) {
      go('recipe/' + recipe.id + (findStore(route.context) ? '/' + route.context : ''));
      message('レシピを保存しました。');
    }
  }

  function saveStore(form) {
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
      id: previous?.id ?? dinerModel.newId(), name,
      genre: String(values.get('genre')), desc: String(values.get('desc')).trim(),
    };
    const next = previous ? stores().map((item) => item.id === store.id ? store : item) : [...stores(), store];
    if (commit({ ...storage.data, stores: next })) {
      go('store/' + store.id);
      message('店舗を保存しました。');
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
    else if (input.id === 'store-genre') document.getElementById('store-preview').src = genres[input.value].image;
    else if (input.id === 'recipe-filter') {
      recipeFilter = input.value;
      document.getElementById('recipe-results').innerHTML = recipeResults();
    } else if (input.dataset.shopping !== undefined) changeShopping(input);
  });

  root.addEventListener('submit', (event) => {
    event.preventDefault();
    if (event.target.dataset.form === 'recipe') saveRecipe(event.target);
    else if (event.target.dataset.form === 'store') saveStore(event.target);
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
