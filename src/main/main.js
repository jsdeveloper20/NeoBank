// Neo Bank — демо-приложение Electron + Tailwind CSS v4
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const store = require('./store');

let win = null;

function createWindow() {
  win = new BrowserWindow({
    width: 1280,
    height: 860,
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

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/* --------------------------- Утилиты переводов --------------------------- */

const CRYPTO = ['BTC', 'ETH', 'USDT'];
const isCrypto = (c) => CRYPTO.includes(c);

// Цена 1 единицы валюты в USD
function usdPrice(data, cur) {
  if (isCrypto(cur)) return data.rates.crypto[cur] ?? null;
  if (data.rates.fiat[cur] != null) return 1 / data.rates.fiat[cur]; // fiat: курс задан как USD-цена единицы
  return null;
}

function fmt(n, digits) {
  return Number(Number(n).toFixed(digits ?? 2));
}

function getAccount(data, currency) {
  return data.accounts.find((a) => a.currency === currency);
}

function pushTx(data, tx) {
  data.transactions.unshift({
    id: 't' + Date.now() + Math.random().toString(36).slice(2, 6),
    ts: Date.now(),
    ...tx,
  });
}

/* ------------------------------- IPC API --------------------------------- */

ipcMain.handle('bank:getState', () => store.load());

// Перевод между своими счетами (конвертация валют/крипты)
ipcMain.handle('bank:internalTransfer', (e, payload) => {
  const data = store.load();
  const { fromCur, toCur, amount } = payload;
  const from = getAccount(data, fromCur);
  const to = getAccount(data, toCur);
  if (!from || !to) return { ok: false, error: 'Счёт не найден' };
  if (!(amount > 0)) return { ok: false, error: 'Введите сумму больше нуля' };

  const priceFrom = usdPrice(data, fromCur);
  const priceTo = usdPrice(data, toCur);
  if (!priceFrom || !priceTo) return { ok: false, error: 'Нет курса для операции' };

  const feePct = fromCur === toCur ? 0 : isCrypto(fromCur) || isCrypto(toCur) ? 0.0025 : 0.005;
  const feeSrc = fmt(amount * feePct, 8);
  const net = amount - feeSrc;
  if (net <= 0) return { ok: false, error: 'Сумма меньше комиссии' };
  if (from.balance < amount) return { ok: false, error: `Недостаточно средств на счёте ${fromCur}` };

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
  return { ok: true, state: data, result: { received, rate: fmt(priceFrom / priceTo, 8), fee: feeSrc } };
});

// Внешний перевод контакту (fiat или crypto on-chain)
ipcMain.handle('bank:sendTransfer', (e, payload) => {
  const data = store.load();
  const { cur, amount, contactId, note } = payload;
  const acc = getAccount(data, cur);
  const contact = data.contacts.find((c) => c.id === contactId);
  if (!acc) return { ok: false, error: 'Счёт не найден' };
  if (!contact) return { ok: false, error: 'Получатель не найден' };
  if (!(amount > 0)) return { ok: false, error: 'Введите сумму больше нуля' };

  const fee = isCrypto(cur)
    ? (cur === 'BTC' ? 0.00012 : cur === 'ETH' ? 0.0021 : 1.5)
    : fmt(Math.max(amount * 0.01, cur === 'RUB' ? 15 : 0.5), 2);
  const total = fmt(amount + fee, 8);
  if (acc.balance < total) return { ok: false, error: `Недостаточно средств (нужно ${total} ${cur} с учётом комиссии)` };

  acc.balance = fmt(acc.balance - total, 8);

  pushTx(data, {
    type: 'out', status: 'processing',
    title: `Перевод: ${contact.name}`,
    cur, amount: fmt(amount, 8), fee, note: note || '',
    meta: isCrypto(cur) ? 'on-chain' : 'SWIFT/карта',
  });

  store.save(data);
  return { ok: true, state: data, result: { fee } };
});

// Пополнение (демо)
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

// Обновление «курсов» (демо-дрift ±1.5%)
ipcMain.handle('bank:refreshRates', () => {
  const data = store.load();
  for (const k of Object.keys(data.rates.crypto)) {
    data.rates.crypto[k] = fmt(data.rates.crypto[k] * (1 + (Math.random() - 0.5) * 0.03), 2);
  }
  for (const k of Object.keys(data.rates.fiat)) {
    if (k === 'USD') continue;
    data.rates.fiat[k] = fmt(data.rates.fiat[k] * (1 + (Math.random() - 0.5) * 0.01), 5);
  }
  store.save(data);
  return { ok: true, state: data };
});
