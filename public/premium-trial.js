'use strict';

const dinerPremiumTrial = (() => {
  const local = location.protocol === 'file:' ||
    (['http:', 'https:'].includes(location.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname));
  const hosted = !local && location.protocol === 'https:';
  if (!local && !hosted) return null;

  const limit = 2;
  const monthFormat = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit',
  });
  const backupFormat = 'kazuyas-diner-premium-trial-v1';

  function monthInJapan(date = new Date()) {
    const parts = Object.fromEntries(monthFormat.formatToParts(date).map(({ type, value }) => [type, value]));
    return parts.year + '-' + parts.month;
  }

  function ledger(value) {
    return typeof value?.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value.month) &&
      Number.isInteger(value.used) && value.used >= 0 && value.used <= limit
      ? { month: value.month, used: value.used } : { month: '', used: 0 };
  }

  function status(data, date) {
    const month = monthInJapan(date);
    const used = data.premiumTrial.month === month ? data.premiumTrial.used : 0;
    return { premium: true, remaining: limit - used, month };
  }

  function createStore(data, store, date) {
    const { remaining, month } = status(data, date);
    if (!remaining) throw new Error('今月は2店舗を追加済みです。');
    return {
      ...data, stores: [...data.stores, store],
      premiumTrial: { month, used: limit - remaining + 1 },
    };
  }

  async function request(action, fields = {}) {
    const response = await fetch('/api/trial', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...fields }), redirect: 'error',
      signal: AbortSignal.timeout(action === 'generate' ? 120_000 : 8000),
    }).catch(() => null);
    const result = response ? await response.json().catch(() => null) : null;
    if (action === 'status' && (result?.enabled === false || response?.status === 404)) return { enabled: false };
    if (!response?.ok || !result) throw new Error(result?.error || '試験版に接続できませんでした。');
    return result;
  }

  async function openHosted(root) {
    const header = '<h1>Premium試験版</h1>';
    const back = '<p><a href="./#plan">通常版に戻る</a></p>';
    root.innerHTML = header + '<p role="status">試験版の利用状況を確認しています。</p>';
    let state;
    try {
      state = await request('status');
    } catch (error) {
      root.innerHTML = header + '<p role="status"></p>' + back;
      root.querySelector('[role="status"]').textContent = error.message;
      return false;
    }
    if (state.unlocked) return true;
    if (!state.enabled) {
      root.innerHTML = header + '<section class="panel plan-panel"><p>この配信先の試験版は準備中です。Vercelで試験用コードを設定し、再デプロイすると利用できます。</p>' + back + '</section>';
      return false;
    }

    root.innerHTML = header + `<section class="panel plan-panel">
      <p>試験用コードで店舗追加を試せます。月額契約は不要です。</p>
      <form class="plan-form" data-form="hosted-trial">
        <label>試験用コード<input type="password" name="code" autocomplete="current-password" autocapitalize="none" maxlength="128" required></label>
        <button type="submit" class="button primary">試験版に入る</button>
      </form>
      <p role="status"></p>${back}
    </section>`;
    const form = root.querySelector('form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = form.elements.namedItem('code');
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        await request('unlock', { code: input.value.trim() });
        input.value = '';
        location.reload();
      } catch (error) {
        root.querySelector('[role="status"]').textContent = error.message;
        input.select();
        input.focus();
      } finally {
        button.disabled = false;
      }
    });
    return false;
  }

  return Object.freeze({ key: 'kazuyas-diner-premium-trial-v1', backupFormat, ledger, status, createStore, hosted, request, openHosted });
})();
