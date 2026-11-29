/* Neo Bank — логика рендерера v2
   Переводы по номеру карты / криптокошельку, лимиты, live-курсы */
const CRYPTO = ['BTC', 'ETH', 'USDT'];
let state = null;
let destKind = 'card';

const $ = (id) => document.getElementById(id);

/* ------------------------------ Форматирование ---------------------------- */
function fmtNum(n, cur) {
  const digits = CRYPTO.includes(cur) ? 6 : 2;
  return Number(n).toLocaleString('ru-RU', { maximumFractionDigits: digits });
}
function fmtUsd(n) {
  return '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
}
function usdPrice(cur) {
  if (!state) return 0;
  if (CRYPTO.includes(cur)) return state.rates.crypto[cur] || 0;
  return 1 / (state.rates.fiat[cur] || 1);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* --------------------------------- Луна (UI) ------------------------------ */
function luhnValid(num) {
  if (!/^\d{13,19}$/.test(num)) return false;
  let sum = 0, dbl = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = Number(num[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}
function cardBrand(n) {
  return /^4/.test(n) ? 'Visa' : /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' : /^220/.test(n) ? 'Мир' : /^3[47]/.test(n) ? 'Amex' : '';
}

/* ---------------------------------- Тосты --------------------------------- */
let toastTimer = null;
function toast(msg, ok = true) {
  const t = $('toast');
  t.textContent = msg;
  t.className =
    'fixed bottom-6 right-6 z-50 max-w-sm rounded-xl px-5 py-4 text-sm font-medium shadow-2xl border ' +
    (ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 4500);
}

/* -------------------------------- Навигация ------------------------------- */
function showView(name) {
  document.querySelectorAll('.view').forEach((v) => v.classList.add('hidden'));
  $('view-' + name).classList.remove('hidden');
  document.querySelectorAll('.nav-btn').forEach((b) => {
    const active = b.dataset.view === name;
    b.classList.toggle('bg-slate-800', active);
    b.classList.toggle('text-emerald-400', active);
    b.classList.toggle('text-slate-300', !active);
    b.classList.toggle('hover:bg-slate-800/60', !active);
  });
}
document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));

/* --------------------- Переключатель карта / криптокошелёк ---------------- */
document.querySelectorAll('.dk-tab').forEach((b) =>
  b.addEventListener('click', () => setDestKind(b.dataset.dk)));

function setDestKind(k) {
  destKind = k;
  document.querySelectorAll('.dk-tab').forEach((b) => {
    const on = b.dataset.dk === k;
    b.classList.toggle('bg-emerald-500/15', on);
    b.classList.toggle('border-emerald-500/50', on);
    b.classList.toggle('text-emerald-300', on);
    b.classList.toggle('bg-slate-900', !on);
    b.classList.toggle('border-slate-700', !on);
    b.classList.toggle('text-slate-400', !on);
  });
  // Автоподбор валюты счёта при выборе крипты
  if (k === 'crypto' && !CRYPTO.includes($('tfCur').value)) $('tfCur').value = 'BTC';
  $('destCardFields').classList.toggle('hidden', k !== 'card');
  $('destCryptoFields').classList.toggle('hidden', k !== 'crypto');
  refreshPreview();
}

/* ----------------------------- Рендер разделов ---------------------------- */
function renderDashboard() {
  $('userName').textContent = state.user.name.split(' ')[0];
  let total = 0, fiatUsd = 0, cryptoUsd = 0;
  for (const a of state.accounts) {
    const usd = a.balance * usdPrice(a.currency);
    total += usd;
    if (CRYPTO.includes(a.currency)) cryptoUsd += usd; else fiatUsd += usd;
  }
  $('totalBalance').textContent = fmtUsd(total);
  $('portfolioSplit').innerHTML = `
    <span>🏦 Фиат: <b class="text-white">${fmtUsd(fiatUsd)}</b></span>
    <span>₿ Крипто: <b class="text-white">${fmtUsd(cryptoUsd)}</b> (${total ? ((cryptoUsd / total) * 100).toFixed(1) : 0}%)</span>`;
  const L = state.limits || {};
  $('limitSummary').textContent = L.singleUsd
    ? `🛡️ Лимиты: ${L.name} · разово ${fmtUsd(L.singleUsd)} · в день ${fmtUsd(L.dailyUsd)} · в месяц ${fmtUsd(L.monthlyUsd)}`
    : '';

  $('accountsGrid').innerHTML = state.accounts.map((a) => {
    const isC = CRYPTO.includes(a.currency);
    const price = usdPrice(a.currency);
    return `
    <div class="rounded-2xl bg-slate-900 border border-slate-800 p-5 hover:border-slate-600 transition group">
      <div class="flex items-center justify-between mb-3">
        <div class="flex items-center gap-2.5">
          <div class="w-10 h-10 rounded-xl ${isC ? 'bg-amber-500/15 text-amber-400' : 'bg-cyan-500/15 text-cyan-400'} grid place-items-center text-lg">${a.flag}</div>
          <div><div class="font-bold">${a.currency}</div><div class="text-[11px] text-slate-500">${esc(a.label)}</div></div>
        </div>
        <span class="text-[10px] uppercase tracking-wide px-2 py-1 rounded-full ${isC ? 'bg-amber-500/10 text-amber-400' : 'bg-cyan-500/10 text-cyan-400'}">${isC ? 'crypto' : 'fiat'}</span>
      </div>
      <div class="text-2xl font-extrabold tracking-tight">${fmtNum(a.balance, a.currency)} <span class="text-sm text-slate-400 font-semibold">${a.currency}</span></div>
      <div class="text-xs text-slate-500 mt-1">≈ ${fmtUsd(a.balance * price)}${isC ? ' · 1 ' + a.currency + ' = ' + fmtUsd(price) : ''}</div>
      <div class="flex gap-2 mt-4 opacity-0 group-hover:opacity-100 transition">
        <button class="quick-ex flex-1 text-xs py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition" data-cur="${a.currency}">🔄 Обменять</button>
        <button class="quick-send flex-1 text-xs py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition" data-cur="${a.currency}">💸 Отправить</button>
      </div>
    </div>`;
  }).join('');

  document.querySelectorAll('.quick-ex').forEach((b) =>
    b.addEventListener('click', () => { showView('exchange'); $('exFrom').value = b.dataset.cur; updateExchange(); }));
  document.querySelectorAll('.quick-send').forEach((b) =>
    b.addEventListener('click', () => {
      showView('transfer');
      $('tfCur').value = b.dataset.cur;
      setDestKind(CRYPTO.includes(b.dataset.cur) ? 'crypto' : 'card');
      updateTransferMeta(); refreshPreview();
    }));
}

function fillSelects() {
  const opts = state.accounts.map((a) => `<option value="${a.currency}">${a.flag} ${a.currency} — ${fmtNum(a.balance, a.currency)}</option>`).join('');
  ['tfCur', 'depCur'].forEach((id) => { $(id).innerHTML = opts; });
  $('exFrom').innerHTML = opts;
  $('exTo').innerHTML = state.accounts.map((a, i) => `<option value="${a.currency}" ${i === 1 ? 'selected' : ''}>${a.flag} ${a.currency}</option>`).join('');

  $('contactsList').innerHTML = state.contacts.slice(0, 8).map((c) => `
    <div class="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-800 transition cursor-pointer pick-contact" data-id="${c.id}">
      <div class="w-9 h-9 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 grid place-items-center text-sm font-bold">${c.kind === 'crypto' ? '₿' : esc(c.name[0])}</div>
      <div class="min-w-0"><div class="text-sm font-medium truncate">${esc(c.name)}</div><div class="text-[11px] text-slate-500">${esc(c.masked || '')} · ${esc(c.bank || '')}</div></div>
    </div>`).join('') || '<div class="text-xs text-slate-500">Пока пусто — первые получатели появятся после переводов</div>';

  document.querySelectorAll('.pick-contact').forEach((el) =>
    el.addEventListener('click', () => {
      const c = state.contacts.find((x) => x.id === el.dataset.id);
      if (!c) return;
      showView('transfer');
      if (c.kind === 'crypto') {
        setDestKind('crypto');
        if (state.accounts.some((a) => a.currency === c.cur)) $('tfCur').value = c.cur;
        $('tfWallet').value = c.dest || '';
        $('tfWalletName').value = c.name;
      } else {
        setDestKind('card');
        $('tfCard').value = c.dest || '';
        $('tfName').value = c.name;
      }
      updateTransferMeta(); refreshPreview();
    }));
}

/* ------------------------- Мета и предпросмотр перевода -------------------- */
function currentDestValue() {
  return destKind === 'crypto' ? $('tfWallet').value.trim() : $('tfCard').value.replace(/\D/g, '');
}

function updateTransferMeta() {
  const cur = $('tfCur').value;
  const acc = state.accounts.find((a) => a.currency === cur);
  $('tfAvailable').textContent = acc ? `${fmtNum(acc.balance, cur)} ${cur}` : '—';
  const amount = parseFloat($('tfAmount').value) || 0;
  let fee = 0;
  if (acc) {
    if (CRYPTO.includes(cur)) fee = cur === 'BTC' ? 0.00012 : cur === 'ETH' ? 0.0021 : 1.5;
    else fee = Math.max(amount * 0.01, cur === 'RUB' ? 15 : 0.5);
  }
  $('tfFee').textContent = `${fee.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${acc?.currency || ''}`;
}

async function refreshPreview() {
  const pv = $('tfPreview'), warn = $('tfLimitWarn');
  const amount = parseFloat($('tfAmount').value) || 0;
  const dest = currentDestValue();
  pv.classList.add('hidden'); warn.classList.add('hidden');
  if (!amount || !dest) return;

  const res = await window.api.previewTransfer({
    cur: $('tfCur').value, amount,
    destKind, dest,
  });
  if (!res.ok) {
    warn.classList.remove('hidden');
    warn.innerHTML = '⚠️ ' + esc(res.error);
    return;
  }
  const p = res.preview;
  pv.classList.remove('hidden');
  pv.innerHTML = `
    <div class="font-semibold text-emerald-300 mb-1">✓ Реквизиты корректны — предпросмотр</div>
    <div class="flex justify-between"><span class="text-slate-400">Получатель</span><span class="font-mono">${esc(String(p.destLabel))}${p.network ? ' · ' + esc(p.network) : ''}</span></div>
    <div class="flex justify-between"><span class="text-slate-400">Сумма</span><span>${fmtNum(p.amount, p.cur)} ${p.cur} ≈ ${fmtUsd(p.usdEquivalent)}</span></div>
    <div class="flex justify-between"><span class="text-slate-400">Комиссия</span><span>${fmtNum(p.fee, p.cur)} ${p.cur}</span></div>
    <div class="flex justify-between font-semibold"><span class="text-slate-300">Спишем всего</span><span class="text-white">${fmtNum(p.total, p.cur)} ${p.cur}</span></div>
    <div class="flex justify-between border-t border-slate-800 pt-1.5 mt-1.5 text-slate-400">
      <span>Остаток дневного лимита</span><span>${fmtUsd(p.remaining.daily)}</span></div>
    <div class="flex justify-between text-slate-400"><span>Остаток месячного лимита</span><span>${fmtUsd(p.remaining.monthly)}</span></div>`;
}

/* ---------------------------------- Лимиты -------------------------------- */
function renderLimits() {
  const L = state.limits || {};
  const daySpent = (state.transactions || [])
    .filter((t) => (t.type === 'out' || t.type === 'convert') && Date.now() - t.ts < 86400000)
    .reduce((s, t) => s + (usdPrice(t.cur) * (Number(t.amount) + Number(t.fee || 0))), 0);
  const monthSpent = (state.transactions || [])
    .filter((t) => (t.type === 'out' || t.type === 'convert') && Date.now() - t.ts < 86400000 * 30)
    .reduce((s, t) => s + (usdPrice(t.cur) * (Number(t.amount) + Number(t.fee || 0))), 0);

  const tiers = [
    ['starter', 'Стартовый', 1000, 3000, 20000],
    ['standard', 'Стандартный', 5000, 15000, 100000],
    ['premium', 'Премиум', 25000, 75000, 500000],
  ];
  $('tierCards').innerHTML = tiers.map(([id, name, s, d, m]) => `
    <button data-tier="${id}" class="tier-btn w-full text-left rounded-xl border p-4 transition ${L.tier === id ? 'border-emerald-500/60 bg-emerald-500/10' : 'border-slate-700 bg-slate-800/40 hover:border-slate-500'}">
      <div class="flex justify-between items-center">
        <span class="font-bold text-sm">${name}</span>
        ${L.tier === id ? '<span class="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300">активен</span>' : ''}
      </div>
      <div class="text-[11px] text-slate-400 mt-1">Разово ${fmtUsd(s)} · день ${fmtUsd(d)} · месяц ${fmtUsd(m)}</div>
    </button>`).join('');
  document.querySelectorAll('.tier-btn').forEach((b) =>
    b.addEventListener('click', async () => {
      const res = await window.api.setLimitTier(b.dataset.tier);
      if (res.ok) { applyState(res.state); toast('Тариф лимитов обновлён 🛡️'); }
      else toast(res.error, false);
    }));

  $('limSingle').value = L.singleUsd || '';
  $('limDaily').value = L.dailyUsd || '';
  $('limMonthly').value = L.monthlyUsd || '';

  const bar = (spent, lim) => {
    const pct = lim ? Math.min(100, (spent / lim) * 100) : 0;
    return `<div class="h-2 rounded-full bg-slate-800 overflow-hidden mt-2"><div class="h-full ${pct > 85 ? 'bg-red-500' : pct > 60 ? 'bg-amber-500' : 'bg-emerald-500'}" style="width:${pct}%"></div></div>
      <div class="flex justify-between text-[11px] text-slate-500 mt-1"><span>${fmtUsd(spent)} использовано</span><span>${fmtUsd(Math.max(0, lim - spent))} осталось</span></div>`;
  };
  $('usageCards').innerHTML = `
    <div class="rounded-2xl bg-slate-900 border border-slate-800 p-5">
      <div class="text-sm font-semibold text-slate-300">Сегодня <span class="text-slate-500 font-normal">/ ${fmtUsd(L.dailyUsd || 0)}</span></div>
      ${bar(daySpent, L.dailyUsd || 0)}
    </div>
    <div class="rounded-2xl bg-slate-900 border border-slate-800 p-5">
      <div class="text-sm font-semibold text-slate-300">За 30 дней <span class="text-slate-500 font-normal">/ ${fmtUsd(L.monthlyUsd || 0)}</span></div>
      ${bar(monthSpent, L.monthlyUsd || 0)}
    </div>`;
}

$('limForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.api.setCustomLimits({
    singleUsd: parseFloat($('limSingle').value),
    dailyUsd: parseFloat($('limDaily').value),
    monthlyUsd: parseFloat($('limMonthly').value),
  });
  if (res.ok) { applyState(res.state); toast('Индивидуальные лимиты сохранены 🛡️'); }
  else toast(res.error, false);
});

/* ------------------------------ Обмен валют ------------------------------- */
function updateExchange() {
  const fromCur = $('exFrom').value, toCur = $('exTo').value;
  const from = state.accounts.find((a) => a.currency === fromCur);
  $('exBalance').textContent = `${fmtNum(from.balance, fromCur)} ${fromCur}`;
  const amount = parseFloat($('exAmount').value) || 0;
  const feePct = fromCur === toCur ? 0 : CRYPTO.includes(fromCur) || CRYPTO.includes(toCur) ? 0.0025 : 0.005;
  const rate = usdPrice(fromCur) / usdPrice(toCur);
  const received = amount * (1 - feePct) * rate;
  $('exReceive').textContent = amount > 0 ? `${fmtNum(received, toCur)} ${toCur}` : '—';
  $('exRate').textContent = `1 ${fromCur} = ${rate.toLocaleString('en-US', { maximumFractionDigits: 6 })} ${toCur}`;
  $('exFee').textContent = `${(feePct * 100).toFixed(2)}%`;
  renderRateCards();
}

function renderRateCards() {
  $('rateCards').innerHTML = CRYPTO.map((c) => `
    <div class="rounded-xl bg-slate-900 border border-slate-800 p-3.5 text-center">
      <div class="text-xs text-slate-500 mb-1">${c}/USD · live</div>
      <div class="font-bold text-amber-400">${fmtUsd(state.rates.crypto[c] || 0)}</div>
    </div>`).join('');
}

/* --------------------------------- История -------------------------------- */
function renderHistory() {
  const txs = state.transactions;
  $('txBody').innerHTML = txs.map((t) => {
    const sign = t.type === 'in' ? '+' : t.type === 'out' ? '−' : '';
    const color = t.type === 'in' ? 'text-emerald-400' : t.type === 'convert' ? 'text-cyan-400' : 'text-slate-200';
    const icon = t.type === 'in' ? '📥' : t.type === 'out' ? (String(t.meta || '').includes('on-chain') ? '⛓️' : '📤') : '🔄';
    let status = '';
    if (t.status === 'done') status = '<span class="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400">Исполнено</span>';
    else if (t.status === 'cancelled') status = '<span class="text-[11px] px-2.5 py-1 rounded-full bg-slate-500/10 text-slate-400">Отменён</span>';
    else status = '<span class="text-[11px] px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 animate-pulse">В обработке</span>';
    const second = t.type === 'convert' ? ` → ${fmtNum(t.outAmount, t.outCur)} ${t.outCur}` : '';
    let actions = '';
    if (t.type === 'out' && t.status === 'processing') {
      actions = `<button class="cancel-tx text-[11px] px-2.5 py-1 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition" data-id="${t.id}">Отменить</button>`;
    } else if (t.type === 'out' && String(t.meta || '').includes('on-chain') && t.destMasked) {
      actions = `<button class="explorer-link text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 text-cyan-400 hover:bg-slate-700 transition" data-cur="${t.cur}" data-dest="${esc(t.destMasked)}">⧉ Эксплорер</button>`;
    }
    return `
    <tr class="border-t border-slate-800 hover:bg-slate-800/40 transition">
      <td class="px-5 py-3.5"><div class="flex items-center gap-3"><span>${icon}</span><div><div class="font-medium">${esc(t.title)}</div><div class="text-[11px] text-slate-500">${esc(t.note || t.meta || '')}</div></div></div></td>
      <td class="px-5 py-3.5 text-slate-400 hidden md:table-cell">${new Date(t.ts).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
      <td class="px-5 py-3.5 text-right font-semibold ${color}">${sign}${fmtNum(t.amount, t.cur)} ${t.cur}${second}</td>
      <td class="px-5 py-3.5 text-right text-slate-500 hidden sm:table-cell">${t.fee ? fmtNum(t.fee, t.cur) : '—'}</td>
      <td class="px-5 py-3.5 text-right">${status}</td>
      <td class="px-5 py-3.5 text-right">${actions}</td>
    </tr>`;
  }).join('');
  $('txEmpty').classList.toggle('hidden', txs.length > 0);

  document.querySelectorAll('.cancel-tx').forEach((b) =>
    b.addEventListener('click', async () => {
      const res = await window.api.cancelTransfer(b.dataset.id);
      if (res.ok) { applyState(res.state); toast('Перевод отменён, средства возвращены ↩️'); }
      else toast(res.error, false);
    }));
  document.querySelectorAll('.explorer-link').forEach((b) =>
    b.addEventListener('click', () => {
      // В демо передаём masked-адрес; в prod должен храниться полный dest у транзакции
      window.api.openExplorer({ cur: b.dataset.cur, value: b.dataset.dest });
    }));
}

/* --------------------------------- Apply ---------------------------------- */
function applyState(newState) {
  state = newState;
  fillSelects();
  renderDashboard();
  renderLimits();
  updateTransferMeta();
  updateExchange();
  renderHistory();
  updateRatesInfo();
}

function updateRatesInfo() {
  const src = state.rates.source || '—';
  $('ratesSource').textContent = src === 'frankfurter.dev + coingecko.com' ? 'live (ECB+CG)' : src;
  $('ratesTime').textContent = state.rates.updatedAt
    ? new Date(state.rates.updatedAt).toLocaleTimeString('ru-RU')
    : 'демо';
}

/* --------------------------------- Формы ---------------------------------- */
// Маска ввода номера карты группами по 4
$('tfCard').addEventListener('input', (e) => {
  const raw = e.target.value.replace(/\D/g, '').slice(0, 19);
  e.target.value = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
  const hint = $('tfCardHint');
  if (raw.length >= 13) {
    const brand = cardBrand(raw);
    hint.innerHTML = luhnValid(raw)
      ? `<span class="text-emerald-400">✓ Номер валиден${brand ? ' · ' + brand : ''}</span>`
      : '<span class="text-red-400">✗ Не проходит проверку Луна</span>';
  } else {
    hint.textContent = 'Проверка: формат + алгоритм Луна (Visa / Mastercard / Мир)';
  }
  refreshPreview();
});
$('tfWallet').addEventListener('input', refreshPreview);
$('tfAmount').addEventListener('input', () => { updateTransferMeta(); refreshPreview(); });
$('tfCur').addEventListener('change', () => {
  updateTransferMeta();
  if (CRYPTO.includes($('tfCur').value) && destKind !== 'crypto') setDestKind('crypto');
  if (!CRYPTO.includes($('tfCur').value) && destKind !== 'card') setDestKind('card');
  refreshPreview();
});

$('transferForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('tfSubmit');
  btn.disabled = true; btn.textContent = 'Отправка…';
  try {
    const res = await window.api.sendTransfer({
      cur: $('tfCur').value,
      amount: parseFloat($('tfAmount').value),
      destKind,
      dest: currentDestValue(),
      recipientName: destKind === 'crypto' ? $('tfWalletName').value : $('tfName').value,
      note: $('tfNote').value,
    });
    if (res.ok) {
      applyState(res.state);
      $('tfAmount').value = ''; $('tfNote').value = '';
      $('tfPreview').classList.add('hidden'); $('tfLimitWarn').classList.add('hidden');
      toast(`Перевод отправлен! Списано ${fmtNum(res.result.total, $('tfCur').value)} ${$('tfCur').value} (комиссия ${res.result.fee}). Статус: «В обработке»`, true);
      showView('history');
    } else toast(res.error, false);
  } finally {
    btn.disabled = false; btn.textContent = 'Проверить и отправить →';
  }
});

$('exForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.api.internalTransfer({
    fromCur: $('exFrom').value,
    toCur: $('exTo').value,
    amount: parseFloat($('exAmount').value),
  });
  if (res.ok) {
    applyState(res.state); $('exAmount').value = '';
    toast(`Обмен выполнен: получено ${fmtNum(res.result.received, $('exTo').value)} ${$('exTo').value}`, true);
  } else toast(res.error, false);
});
['exFrom', 'exTo'].forEach((id) => $(id).addEventListener('change', updateExchange));
$('exAmount').addEventListener('input', updateExchange);
$('exSwap').addEventListener('click', () => {
  const f = $('exFrom').value; $('exFrom').value = $('exTo').value; $('exTo').value = f; updateExchange();
});

$('depForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.api.deposit({ cur: $('depCur').value, amount: parseFloat($('depAmount').value) });
  if (res.ok) { applyState(res.state); $('depAmount').value = ''; closeModal(); toast('Счёт пополнен ✓', true); }
  else toast(res.error, false);
});

$('btnRefreshRates').addEventListener('click', async () => {
  const btn = $('btnRefreshRates');
  btn.textContent = '↻ Загрузка курсов…';
  const res = await window.api.refreshRates();
  btn.textContent = '↻ Обновить курсы (live API)';
  if (res.ok) {
    applyState(res.state);
    toast(res.live ? 'Курсы обновлены из ECB / CoinGecko ↻' : 'Нет связи — показаны последние сохранённые курсы', res.live);
  }
});

// Live-обновление статуса платежа из главного процесса
window.api.onTxUpdate(({ id, status }) => {
  const t = state?.transactions?.find((x) => x.id === id);
  if (t) { t.status = status; renderHistory(); renderLimits(); renderDashboard(); toast('Перевод исполнен ✓ средства зачислены получателю'); }
});

/* -------------------------------- Модалка --------------------------------- */
function openModal(id) {
  if (id === 'limits-modal') { showView('limits'); closeModal(); return; }
  const m = $(id); if (!m) return;
  m.classList.remove('hidden'); m.classList.add('flex');
}
function closeModal() { document.querySelectorAll('.modal').forEach((m) => { m.classList.add('hidden'); m.classList.remove('flex'); }); }
document.querySelectorAll('.open-modal').forEach((b) => b.addEventListener('click', () => openModal(b.dataset.goto)));
document.querySelectorAll('.close-modal').forEach((b) => b.addEventListener('click', closeModal));
document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(); }));

/* ---------------------------------- Старт --------------------------------- */
(async () => {
  const res = await window.api.getState();
  applyState(res);
  setDestKind('card');
  showView('dashboard');
})();
