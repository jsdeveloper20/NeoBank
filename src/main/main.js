// Neo Bank — главный процесс Electron v2
// Реальные курсы (frankfurter.dev + CoinGecko), лимиты переводов,
// перевод по номеру карты (LUHN) и на криптокошелёк (BTC/ETH/USDT TRC20/ERC20).
const { app, BrowserWindow, ipcMain, Notification, shell } = require('electron');
const path = require('path');
const store = require('./store');
const limits = require('./limits');
const V = require('./validators');

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1300,
    height: 880,
    minWidth: 980,
    minHeight: 640,
    title: 'Neo Bank',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  win.loadFile(path.join(__dirname, '../renderer/index.html'));
  if (process.env.NODE_ENV === 'development') win.webContents.openDevTools();
}

app.whenReady().then(async () => {
  createWindow();
  // При старте подтягиваем живые курсы (если есть интернет)
  const data = store.load();
  const stale = !data.rates.updatedAt || Date.now() - data.rates.updatedAt > 15 * 60 * 1000;
  if (stale) await store.refreshLiveRates(data).catch(() => {});
  store.save(data);
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/* --------------------------- Утилиты финансовых операций ------------------ */

const CRYPTO = ['BTC', 'ETH', 'USDT'];
const isCrypto = (c) => CRYPTO.includes(c);
const FIAT = ['USD', 'EUR', 'RUB', 'GBP', 'CNY'];

function fmt(n, digits) {
  return Number(Number(n).toFixed(digits ?? 2));
}

function getAccount(data, currency) {
  return data.accounts.find((a) => a.currency === currency);
}

function pushTx(data, tx) {
  const id = 't' + Date.now() + Math.random().toString(36).slice(2, 6);
  data.transactions.unshift({ id, ts: Date.now(), ...tx });
  return id;
}

// Комиссия сети для крипты (демо-значения как у бирж)
function cryptoFee(cur) {
  return cur === 'BTC' ? 0.00012 : cur === 'ETH' ? 0.0021 : 1.5;
}
// Комиссия фиатного перевода: 1%, но не меньше минимума
function fiatFee(cur, amount) {
  const min = cur === 'RUB' ? 15 : cur === 'USD' ? 0.5 : cur === 'EUR' ? 0.5 : 1;
  return fmt(Math.max(amount * 0.01, min), 2);
}

// Системное уведомление о статусе платежа
function notify(title, body) {
  try {
    if (Notification.isSupported()) new Notification({ title, body }).show();
  } catch {}
}

// «Бэкенд»: имитация обработки внешнего платежа с финальным статусом.
// В реальном приложении здесь был бы запрос к платёжному шлюзу / блокчейн-ноде.
function settleTransfer(txId) {
  setTimeout(() => {
    const data = store.load();
    const t = data.transactions.find((x) => x.id === txId);
    if (!t || t.status !== 'processing') return;
    t.status = 'done';
    t.settledAt = Date.now();
    store.save(data);
    notify('Neo Bank: перевод исполнен ✓', `${t.title} · ${t.amount} ${t.cur}`);
    if (win && !win.isDestroyed()) win.webContents.send('bank:txUpdate', { id: txId, status: 'done' });
  }, 8000 + Math.random() * 7000);
}

/* --------------------------------- IPC API -------------------------------- */

ipcMain.handle('bank:getState', () => {
  const data = store.load();
  limits.ensureLimits(data);
  return data;
});

// Загрузка реальных курсов из внешних API
ipcMain.handle('bank:refreshRates', async () => {
  const data = store.load();
  const res = await store.refreshLiveRates(data);
  store.save(data);
  return { ok: true, state: data, live: res.ok, errors: res.errors };
});

// Предпросмотр перевода: валидация реквизитов + расчёт комиссии + проверка лимитов
ipcMain.handle('bank:previewTransfer', (e, payload) => {
  const data = store.load();
  const acc = getAccount(data, payload.cur);
  if (!acc) return { ok: false, error: 'Счёт не найден' };
  const amount = Number(payload.amount);
  if (!(amount > 0)) return { ok: false, error: 'Введите сумму больше нуля' };

  let dest = null;
  if (payload.destKind === 'crypto') {
    dest = V.validateCryptoAddress(payload.cur, payload.dest);
    if (!dest.ok) return dest;
  } else {
    dest = V.validateCard(payload.dest);
    if (!dest.ok) return dest;
  }

  const fee = isCrypto(payload.cur) ? cryptoFee(payload.cur) : fiatFee(payload.cur, amount);
  const total = fmt(amount + fee, 8);
  if (acc.balance < total) {
    return { ok: false, error: `Недостаточно средств: нужно ${total} ${payload.cur} (сумма + комиссия сети)` };
  }

  const amountUsd = limits.usdValue(data, payload.cur, total);
  const lim = limits.checkLimit(data, amountUsd);
  if (!lim.ok) return { ok: false, error: lim.error };

  return {
    ok: true,
    preview: {
      cur: payload.cur, amount: fmt(amount, 8), fee, total,
      usdEquivalent: fmt(amountUsd, 2),
      destKind: payload.destKind, destLabel: dest.masked || dest.value || dest.network,
      network: dest.network || dest.brand || null,
      balanceAfter: fmt(acc.balance - total, 8),
      remaining: lim.remaining,
    },
  };
});

// Исполнение перевода: по номеру карты или криптокошельку
ipcMain.handle('bank:sendTransfer', (e, payload) => {
  const data = store.load();
  const acc = getAccount(data, payload.cur);
  if (!acc) return { ok: false, error: 'Счёт не найден' };
  const amount = Number(payload.amount);
  if (!(amount > 0)) return { ok: false, error: 'Введите сумму больше нуля' };

  let dest = null;
  if (payload.destKind === 'crypto') {
    dest = V.validateCryptoAddress(payload.cur, payload.dest);
    if (!dest.ok) return dest;
  } else {
    dest = V.validateCard(payload.dest);
    if (!dest.ok) return dest;
  }

  const fee = isCrypto(payload.cur) ? cryptoFee(payload.cur) : fiatFee(payload.cur, amount);
  const total = fmt(amount + fee, 8);
  if (acc.balance < total) {
    return { ok: false, error: `Недостаточно средств: нужно ${total} ${payload.cur}` };
  }

  // Повторная проверка лимитов на момент исполнения
  const amountUsd = limits.usdValue(data, payload.cur, total);
  const lim = limits.checkLimit(data, amountUsd);
  if (!lim.ok) return { ok: false, error: lim.error };

  acc.balance = fmt(acc.balance - total, 8);

  const label = payload.recipientName?.trim() || (payload.destKind === 'crypto' ? 'Криптокошелёк' : 'По номеру карты');
  const txId = pushTx(data, {
    type: 'out', status: 'processing',
    title: `Перевод: ${label}`,
    cur: payload.cur, amount: fmt(amount, 8), fee,
    note: payload.note || '',
    meta: payload.destKind === 'crypto' ? `${dest.network} · on-chain` : `${dest.brand} · ${V.prettyCard(dest.value).slice(0, 9)}…`,
    destMasked: dest.masked || (dest.value.length > 10 ? dest.value.slice(0, 6) + '…' + dest.value.slice(-4) : dest.value),
  });

  // Сохраняем получателя в частые (без дублей)
  const dup = data.contacts.find((c) => c.dest && c.dest === dest.value);
  if (!dup) {
    data.contacts.unshift({
      id: 'c' + Date.now(), name: label, kind: payload.destKind,
      cur: payload.cur, dest: dest.value,
      masked: dest.masked || (dest.value.slice(0, 6) + '…' + dest.value.slice(-4)),
      bank: dest.network || dest.brand || 'Банковский перевод',
    });
  }

  store.save(data);
  settleTransfer(txId);
  notify('Neo Bank: перевод отправлен', `${label}: ${fmt(amount, 8)} ${payload.cur} · комиссия ${fee} ${payload.cur}`);
  return { ok: true, state: data, result: { fee, total, txId, dest: dest.masked || dest.value, network: dest.network || dest.brand } };
});

// Перевод между своими счетами (конвертация) — тоже через лимиты
ipcMain.handle('bank:internalTransfer', (e, payload) => {
  const data = store.load();
  const { fromCur, toCur, amount } = payload;
  const from = getAccount(data, fromCur);
  const to = getAccount(data, toCur);
  if (!from || !to) return { ok: false, error: 'Счёт не найден' };
  if (!(amount > 0)) return { ok: false, error: 'Введите сумму больше нуля' };

  const priceFrom = limits.usdValue(data, fromCur, 1);
  const priceTo = limits.usdValue(data, toCur, 1);
  if (!priceFrom || !priceTo) return { ok: false, error: 'Нет курса для операции' };

  const feePct = fromCur === toCur ? 0 : isCrypto(fromCur) || isCrypto(toCur) ? 0.0025 : 0.005;
  const feeSrc = fmt(amount * feePct, 8);
  const net = amount - feeSrc;
  if (net <= 0) return { ok: false, error: 'Сумма меньше комиссии' };
  if (from.balance < amount) return { ok: false, error: `Недостаточно средств на счёте ${fromCur}` };

  const amountUsd = limits.usdValue(data, fromCur, amount);
  const lim = limits.checkLimit(data, amountUsd);
  if (!lim.ok) return { ok: false, error: lim.error };

  const received = fmt((net * priceFrom) / priceTo, 8);
  from.balance = fmt(from.balance - amount, 8);
  to.balance = fmt(to.balance + received, 8);

  pushTx(data, {
    type: 'convert', status: 'done',
    title: `Конвертация ${fromCur} → ${toCur}`,
    cur: fromCur, amount: fmt(amount, 8), fee: feeSrc,
    outCur: toCur, outAmount: received, note: payload.note || '',
  });

  store.save(data);
  return { ok: true, state: data, result: { received, rate: fmt(priceFrom / priceTo, 8), fee: feeSrc, remaining: lim.remaining } };
});

// Пополнение счёта (внутреннее, лимитами не ограничено)
ipcMain.handle('bank:deposit', (e, payload) => {
  const data = store.load();
  const acc = getAccount(data, payload.cur);
  if (!acc) return { ok: false, error: 'Счёт не найден' };
  if (!(payload.amount > 0)) return { ok: false, error: 'Введите сумму больше нуля' };
  acc.balance = fmt(acc.balance + payload.amount, 8);
  pushTx(data, {
    type: 'in', status: 'done', title: 'Пополнение счёта',
    cur: payload.cur, amount: fmt(payload.amount, 8), fee: 0, note: payload.note || '',
  });
  store.save(data);
  return { ok: true, state: data };
});

/* ------------------------------ Управление лимитами ----------------------- */

ipcMain.handle('bank:getLimits', () => {
  const data = store.load();
  return { ok: true, ...limits.usage(data), presets: limits.PRESETS };
});

ipcMain.handle('bank:setLimitTier', (e, tier) => {
  const data = store.load();
  const p = limits.PRESETS[tier];
  if (!p) return { ok: false, error: 'Неизвестный тариф лимитов' };
  data.limits = { tier, ...p };
  store.save(data);
  return { ok: true, state: data, usage: limits.usage(data) };
});

ipcMain.handle('bank:setCustomLimits', (e, payload) => {
  const data = store.load();
  const L = limits.ensureLimits(data);
  const nums = ['singleUsd', 'dailyUsd', 'monthlyUsd'];
  for (const k of nums) {
    const v = Number(payload[k]);
    if (!(v > 0)) return { ok: false, error: 'Все лимиты должны быть положительными числами (USD)' };
  }
  if (payload.singleUsd > payload.dailyUsd) return { ok: false, error: 'Разовый лимит не может превышать дневной' };
  if (payload.dailyUsd > payload.monthlyUsd) return { ok: false, error: 'Дневной лимит не может превышать месячный' };
  Object.assign(L, { tier: 'custom', name: 'Индивидуальный' }, Object.fromEntries(nums.map((k) => [k, Number(payload[k])])));
  store.save(data);
  return { ok: true, state: data, usage: limits.usage(data) };
});

// Отмена перевода в статусе «В обработке» с возвратом средств
ipcMain.handle('bank:cancelTransfer', (e, txId) => {
  const data = store.load();
  const t = data.transactions.find((x) => x.id === txId);
  if (!t) return { ok: false, error: 'Операция не найдена' };
  if (t.type !== 'out' || t.status !== 'processing') return { ok: false, error: 'Отменить можно только исходящий перевод «В обработке»' };
  const acc = getAccount(data, t.cur);
  if (acc) acc.balance = fmt(acc.balance + Number(t.amount) + Number(t.fee || 0), 8);
  t.status = 'cancelled';
  store.save(data);
  notify('Neo Bank: перевод отменён', `${t.title} · средства возвращены (${t.amount} ${t.cur})`);
  return { ok: true, state: data };
});

// Ссылки на блокчейн-эксплореры (реальная проверка транзакций on-chain)
ipcMain.handle('bank:openExplorer', (e, { cur, value }) => {
  const url =
    cur === 'BTC' ? `https://mempool.space/address/${value}` :
    cur === 'ETH' ? `https://etherscan.io/address/${value}` :
    value.startsWith('T') ? `https://tronscan.org/#/address/${value}` :
    `https://etherscan.io/address/${value}`;
  shell.openExternal(url);
  return { ok: true, url };
});
