'use strict';

const dinerPremiumTrial = (() => {
  const local = location.protocol === 'file:' ||
    (['http:', 'https:'].includes(location.protocol) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname));
  if (!local) return null;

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

  return Object.freeze({ key: 'kazuyas-diner-premium-trial-v1', backupFormat, ledger, status, createStore });
})();
