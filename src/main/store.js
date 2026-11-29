// Простое хранилище состояния «банка» в главном процессе (JSON-файл в userData)
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const FILE = () => path.join(app.getPath('userData'), 'neo-bank-data.json');

const seed = () => ({
  user: { name: 'Алексей Смирнов', card: '•••• 4276' },
  accounts: [
    { id: 'usd', currency: 'USD', label: 'Доллар США', balance: 5240.75, flag: '🇺🇸' },
    { id: 'eur', currency: 'EUR', label: 'Евро', balance: 1830.4, flag: '🇪🇺' },
    { id: 'rub', currency: 'RUB', label: 'Российский рубль', balance: 152300, flag: '🇷🇺' },
    { id: 'btc', currency: 'BTC', label: 'Bitcoin', balance: 0.0842, flag: '₿' },
    { id: 'eth', currency: 'ETH', label: 'Ethereum', balance: 1.35, flag: 'Ξ' },
    { id: 'usdt', currency: 'USDT', label: 'Tether', balance: 980.5, flag: '💵' },
  ],
  // Демо-курсы (в реальном приложении — обновление через API CoinGecko / ЦБ):
  // fiat — цена 1 USD в данной валюте; crypto — цена 1 монеты в USD
  rates: {
    fiat: { USD: 1, EUR: 0.925, RUB: 78.5 },
    crypto: { BTC: 97250, ETH: 3410, USDT: 1 },
  },
  contacts: [
    { id: 'c1', name: 'Мария Иванова', card: '•••• 8812', bank: 'Neo Bank' },
    { id: 'c2', name: 'Дмитрий Петров', card: '•••• 3341', bank: 'Alpha Bank' },
    { id: 'c3', name: 'Binance (ID 55214)', card: 'crypto', bank: 'Crypto Wallet' },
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
    return JSON.parse(raw);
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

module.exports = { load, save };
