// Хранилище состояния «банка» (JSON-файл в userData) + загрузка РЕАЛЬНЫХ курсов.
// Фиат:   frankfurter.dev  (ECB)          — цена 1 USD в валюте
// Крипто: CoinGecko simple/price          — цена 1 монеты в USD
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const FILE = () => path.join(app.getPath('userData'), 'neo-bank-data.json');

const FIAT_LIST = ['EUR', 'RUB', 'GBP', 'CNY'];
const CRYPTO_IDS = { BTC: 'bitcoin', ETH: 'ethereum', USDT: 'tether' };

const httpGetJson = (url, timeoutMs = 8000) =>
  new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? require('https') : require('http');
    const req = lib.get(url, { headers: { 'User-Agent': 'NeoBank-Electron/2.0' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume();
        return resolve(httpGetJson(res.headers.location, timeoutMs)); // редиректы
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      let raw = '';
      res.on('data', (d) => (raw += d));
      res.on('end', () => { try { resolve(JSON.parse(raw)); } catch (e) { reject(e); } });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
  });

async function fetchFiatRates() {
  const j = await httpGetJson('https://api.frankfurter.dev/v1/latest?base=USD&symbols=' + FIAT_LIST.join(','));
  const out = { USD: 1 };
  for (const k of FIAT_LIST) if (j.rates?.[k]) out[k] = Number(j.rates[k]);
  return out;
}

async function fetchCryptoRates() {
  const ids = Object.values(CRYPTO_IDS).join(',');
  const j = await httpGetJson(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`);
  const out = {};
  for (const [sym, id] of Object.entries(CRYPTO_IDS)) {
    if (j[id]?.usd != null) out[sym] = Number(j[id].usd);
  }
  if (!out.USDT) out.USDT = 1;
  return out;
}

// Реальные курсы с graceful fallback на сохранённые/демо
async function refreshLiveRates(data) {
  const errors = [];
  try { data.rates.fiat = { ...data.rates.fiat, ...(await fetchFiatRates()) }; }
  catch (e) { errors.push('fiat: ' + e.message); }
  try { data.rates.crypto = { ...data.rates.crypto, ...(await fetchCryptoRates()) }; }
  catch (e) { errors.push('crypto: ' + e.message); }
  data.rates.updatedAt = Date.now();
  data.rates.source = errors.length ? 'fallback (нет сети)' : 'frankfurter.dev + coingecko.com';
  return { ok: errors.length === 0, errors };
}

const seed = () => ({
  user: { name: 'Алексей Смирнов', card: '•••• 4276', verified: true },
  accounts: [
    { id: 'usd', currency: 'USD', label: 'Доллар США', balance: 5240.75, flag: '🇺🇸' },
    { id: 'eur', currency: 'EUR', label: 'Евро', balance: 1830.4, flag: '🇪🇺' },
    { id: 'rub', currency: 'RUB', label: 'Российский рубль', balance: 152300, flag: '🇷🇺' },
    { id: 'btc', currency: 'BTC', label: 'Bitcoin', balance: 0.0842, flag: '₿' },
    { id: 'eth', currency: 'ETH', label: 'Ethereum', balance: 1.35, flag: 'Ξ' },
    { id: 'usdt', currency: 'USDT', label: 'Tether', balance: 980.5, flag: '💵' },
  ],
  // fiat — цена 1 USD в данной валюте; crypto — цена 1 монеты в USD
  rates: {
    fiat: { USD: 1, EUR: 0.9127, RUB: 78.5, GBP: 0.7621, CNY: 6.6544 },
    crypto: { BTC: 97250, ETH: 3410, USDT: 1 },
    updatedAt: null, source: 'seed',
  },
  // Лимиты переводов (USD-эквивалент). tier: starter | standard | premium
  limits: { tier: 'standard', name: 'Стандартный', singleUsd: 5000, dailyUsd: 15000, monthlyUsd: 100000 },
  contacts: [
    { id: 'c1', name: 'Мария Иванова', kind: 'card', dest: '4276123456780005', masked: '•••• 0005', bank: 'Neo Bank · Visa' },
    { id: 'c2', name: 'Дмитрий Петров', kind: 'card', dest: '5559751234567800', masked: '•••• 7800', bank: 'Alpha Bank · Mastercard' },
    { id: 'c3', name: 'Binance (холод. кошелёк)', kind: 'crypto', cur: 'BTC', dest: 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq', masked: 'bc1q…5mdq', bank: 'Bitcoin' },
  ],
  transactions: [
    {
      id: 't-seed-1', ts: Date.now() - 86400000 * 2, type: 'in', status: 'done',
      title: 'Входящий перевод: Мария Иванова', cur: 'USD', amount: 250, fee: 0, note: 'Возврат долга',
    },
    {
      id: 't-seed-2', ts: Date.now() - 86400000 * 5, type: 'out', status: 'done',
      title: 'Исходящий перевод: Дмитрий Петров', cur: 'RUB', amount: 5000, fee: 15, note: 'Оплата обеда', meta: 'карта',
    },
  ],
});

function load() {
  try {
    const raw = fs.readFileSync(FILE(), 'utf8');
    const data = JSON.parse(raw);
    if (!data.limits) data.limits = seed().limits; // миграция старых профилей
    if (!data.rates.updatedAt) data.rates.updatedAt = null;
    return data;
  } catch {
    const data = seed();
    save(data);
    return data;
  }
}

function save(data) {
  try {
    fs.mkdirSync(path.dirname(FILE()), { recursive: true });
    fs.writeFileSync(FILE(), JSON.stringify(data, null, 2));
  } catch (e) {
    console.error('store.save error:', e);
  }
}

module.exports = { load, save, refreshLiveRates, seed };
