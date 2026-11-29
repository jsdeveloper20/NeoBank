// Модуль лимитов Neo Bank.
// Лимиты хранятся в профиле (data.limits), операции — в data.transactions.
// Проверка: разовая сумма, дневной и месячный оборот в USD-эквиваленте.

const DAY = 86400000;

const PRESETS = {
  starter: { name: 'Стартовый', singleUsd: 1000, dailyUsd: 3000, monthlyUsd: 20000 },
  standard: { name: 'Стандартный', singleUsd: 5000, dailyUsd: 15000, monthlyUsd: 100000 },
  premium: { name: 'Премиум', singleUsd: 25000, dailyUsd: 75000, monthlyUsd: 500000 },
};

function ensureLimits(data) {
  if (!data.limits) {
    data.limits = { tier: 'standard', ...PRESETS.standard };
  }
  return data.limits;
}

// Сумма списания (с комиссией) в USD-эквиваленте
function usdValue(data, cur, amount) {
  if (data.rates?.crypto?.[cur] != null) return amount * data.rates.crypto[cur];
  const perUsd = data.rates?.fiat?.[cur];
  return perUsd ? amount / perUsd : amount; // по умолчанию считаем USD
}

// Оборот по исходящим операциям за период (out + convert, включая processing)
function spentUsd(data, ms) {
  const since = Date.now() - ms;
  let sum = 0;
  for (const t of data.transactions || []) {
    if ((t.type === 'out' || t.type === 'convert') && t.ts >= since) {
      const charged = (Number(t.amount) || 0) + (Number(t.fee) || 0);
      sum += usdValue(data, t.cur, charged);
    }
  }
  return sum;
}

// Возвращает { ok, error?, remaining? }
function checkLimit(data, amountUsd, opts = {}) {
  const L = ensureLimits(data);
  const fmt$ = (n) => '$' + Number(n.toFixed(2)).toLocaleString('en-US');

  if (amountUsd > L.singleUsd) {
    return { ok: false, error: `Превышен лимит на разовую операцию: максимум ${fmt$(L.singleUsd)} (заявлено ${fmt$(amountUsd)})` };
  }
  const daySpent = spentUsd(data, DAY);
  if (daySpent + amountUsd > L.dailyUsd) {
    return { ok: false, error: `Превышен дневной лимит переводов: ${fmt$(L.dailyUsd)}. Осталось сегодня: ${fmt$(Math.max(0, L.dailyUsd - daySpent))}` };
  }
  const monthSpent = spentUsd(data, DAY * 30);
  if (monthSpent + amountUsd > L.monthlyUsd) {
    return { ok: false, error: `Превышен месячный лимит переводов: ${fmt$(L.monthlyUsd)}. Осталось в этом месяце: ${fmt$(Math.max(0, L.monthlyUsd - monthSpent))}` };
  }
  return {
    ok: true,
    remaining: {
      single: Math.max(0, L.singleUsd - amountUsd),
      daily: Math.max(0, L.dailyUsd - daySpent - amountUsd),
      monthly: Math.max(0, L.monthlyUsd - monthSpent - amountUsd),
      daySpent, monthSpent,
    },
  };
}

function usage(data) {
  const L = ensureLimits(data);
  return { limits: L, daySpent: spentUsd(data, DAY), monthSpent: spentUsd(data, DAY * 30) };
}

module.exports = { ensureLimits, checkLimit, usdValue, spentUsd, usage, PRESETS };
