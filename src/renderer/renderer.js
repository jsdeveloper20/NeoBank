/* Neo Bank — логика рендерера */
const CRYPTO = ['BTC', 'ETH', 'USDT'];
let state = null;

const $ = (id) => document.getElementById(id);

/* ------------------------------ Форматирование ---------------------------- */
function fmtNum(n, cur) {
  const digits = CRYPTO.includes(cur) ? 6 : 2;
  return Number(n).toLocaleString('ru-RU', { maximumFractionDigits: digits });
}
function usdPrice(cur) {
  if (!state) return 0;
  if (CRYPTO.includes(cur)) return state.rates.crypto[cur] || 0;
  return 1 / (state.rates.fiat[cur] || 1);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* --------------------------------- Тосты --------------------------------- */
let toastTimer = null;
function toast(msg, ok = true) {
  const t = $('toast');
  t.textContent = msg;
  t.className =
    'fixed bottom-6 right-6 z-50 max-w-sm rounded-xl px-5 py-4 text-sm font-medium shadow-2xl border ' +
    (ok ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
}

/* ------------------------------- Навигация -------------------------------- */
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

/* ----------------------------- Рендер разделов ---------------------------- */
function renderDashboard() {
  $('userName').textContent = state.user.name.split(' ')[0];
  let total = 0, fiatUsd = 0, cryptoUsd = 0;
  for (const a of state.accounts) {
    const usd = a.balance * usdPrice(a.currency);
    total += usd;
    if (CRYPTO.includes(a.currency)) cryptoUsd += usd; else fiatUsd += usd;
  }
  $('totalBalance').textContent = '$' + total.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: 2 });
  $('portfolioSplit').innerHTML = `
    <span>🏦 Фиат: <b class="text-white">$${fiatUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b></span>
    <span>₿ Крипто: <b class="text-white">$${cryptoUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}</b> (${total ? ((cryptoUsd / total) * 100).toFixed(1) : 0}%)</span>`;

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
      <div class="text-xs text-slate-500 mt-1">≈ $${(a.balance * price).toLocaleString('en-US', { maximumFractionDigits: 2 })}${isC ? ' · 1 ' + a.currency + ' = $' + price.toLocaleString('en-US') : ''}</div>
      <div class="flex gap-2 mt-4 opacity-0 group-hover:opacity-100 transition">
        <button class="quick-ex flex-1 text-xs py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition" data-cur="${a.currency}">🔄 Обменять</button>
        <button class="quick-send flex-1 text-xs py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition" data-cur="${a.currency}">💸 Отправить</button>
      </div>
    </div>`;
  }).join('');

  document.querySelectorAll('.quick-ex').forEach((b) =>
    b.addEventListener('click', () => { showView('exchange'); $('exFrom').value = b.dataset.cur; updateExchange(); }));
  document.querySelectorAll('.quick-send').forEach((b) =>
    b.addEventListener('click', () => { showView('transfer'); $('tfCur').value = b.dataset.cur; updateTransferMeta(); }));
}

function fillSelects() {
  const opts = state.accounts.map((a) => `<option value="${a.currency}">${a.flag} ${a.currency} — ${fmtNum(a.balance, a.currency)}</option>`).join('');
  ['tfCur', 'depCur'].forEach((id) => { $(id).innerHTML = opts; });
  $('exFrom').innerHTML = opts;
  $('exTo').innerHTML = state.accounts.map((a, i) => `<option value="${a.currency}" ${i === 1 ? 'selected' : ''}>${a.flag} ${a.currency}</option>`).join('');
  $('tfContact').innerHTML = state.contacts.map((c) => `<option value="${c.id}">${esc(c.name)} · ${esc(c.bank)}</option>`).join('');
  $('contactsList').innerHTML = state.contacts.map((c) => `
    <div class="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-800 transition cursor-pointer pick-contact" data-id="${c.id}">
      <div class="w-9 h-9 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 grid place-items-center text-sm font-bold">${esc(c.name[0])}</div>
      <div class="min-w-0"><div class="text-sm font-medium truncate">${esc(c.name)}</div><div class="text-[11px] text-slate-500">${esc(c.card)} · ${esc(c.bank)}</div></div>
    </div>`).join('');
  document.querySelectorAll('.pick-contact').forEach((el) =>
    el.addEventListener('click', () => { $('tfContact').value = el.dataset.id; showView('transfer'); }));
}

function updateTransferMeta() {
  const acc = state.accounts.find((a) => a.currency === $('tfCur').value);
  $('tfAvailable').textContent = acc ? `${fmtNum(acc.balance, acc.currency)} ${acc.currency}` : '—';
  const amount = parseFloat($('tfAmount').value) || 0;
  let fee = 0;
  if (acc) {
    if (CRYPTO.includes(acc.currency)) fee = acc.currency === 'BTC' ? 0.00012 : acc.currency === 'ETH' ? 0.0021 : 1.5;
    else fee = Math.max(amount * 0.01, acc.currency === 'RUB' ? 15 : 0.5);
  }
  $('tfFee').textContent = `${fee.toLocaleString('ru-RU', { maximumFractionDigits: 6 })} ${acc?.currency || ''}`;
}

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
  const pairs = [['BTC', 'USD'], ['ETH', 'USD'], ['USDT', 'USD']];
  $('rateCards').innerHTML = pairs.map(([c]) => `
    <div class="rounded-xl bg-slate-900 border border-slate-800 p-3.5 text-center">
      <div class="text-xs text-slate-500 mb-1">${c}/USD</div>
      <div class="font-bold text-amber-400">$${(state.rates.crypto[c] || 0).toLocaleString('en-US')}</div>
    </div>`).join('');
}

function renderHistory() {
  const txs = state.transactions;
  $('txBody').innerHTML = txs.map((t) => {
    const sign = t.type === 'in' ? '+' : t.type === 'out' ? '−' : '';
    const color = t.type === 'in' ? 'text-emerald-400' : t.type === 'convert' ? 'text-cyan-400' : 'text-slate-200';
    const icon = t.type === 'in' ? '📥' : t.type === 'out' ? '📤' : '🔄';
    const status = t.status === 'done'
      ? '<span class="text-[11px] px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400">Исполнено</span>'
      : '<span class="text-[11px] px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 animate-pulse">В обработке</span>';
    const second = t.type === 'convert' ? ` → ${fmtNum(t.outAmount, t.outCur)} ${t.outCur}` : '';
    return `
    <tr class="border-t border-slate-800 hover:bg-slate-800/40 transition">
      <td class="px-5 py-3.5"><div class="flex items-center gap-3"><span>${icon}</span><div><div class="font-medium">${esc(t.title)}</div><div class="text-[11px] text-slate-500">${esc(t.note || t.meta || '')}</div></div></div></td>
      <td class="px-5 py-3.5 text-slate-400 hidden md:table-cell">${new Date(t.ts).toLocaleString('ru-RU', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
      <td class="px-5 py-3.5 text-right font-semibold ${color}">${sign}${fmtNum(t.amount, t.cur)} ${t.cur}${second}</td>
      <td class="px-5 py-3.5 text-right text-slate-500 hidden sm:table-cell">${t.fee ? fmtNum(t.fee, t.cur) : '—'}</td>
      <td class="px-5 py-3.5 text-right">${status}</td>
    </tr>`;
  }).join('');
  $('txEmpty').classList.toggle('hidden', txs.length > 0);
}

function applyState(newState) {
  state = newState;
  fillSelects();
  renderDashboard();
  updateTransferMeta();
  updateExchange();
  renderHistory();
}

/* -------------------------------- Формы ---------------------------------- */
$('transferForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const res = await window.api.sendTransfer({
    cur: $('tfCur').value,
    amount: parseFloat($('tfAmount').value),
    contactId: $('tfContact').value,
    note: $('tfNote').value,
  });
  if (res.ok) { applyState(res.state); $('tfAmount').value = ''; $('tfNote').value = ''; toast(`Перевод отправлен! Комиссия сети: ${res.result.fee}`, true); showView('history'); }
  else toast(res.error, false);
});
$('tfCur').addEventListener('change', updateTransferMeta);
$('tfAmount').addEventListener('input', updateTransferMeta);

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
  const res = await window.api.refreshRates();
  if (res.ok) {
    applyState(res.state);
    $('ratesTime').textContent = new Date().toLocaleTimeString('ru-RU');
    toast('Курсы обновлены ↻', true);
  }
});

/* -------------------------------- Модалка -------------------------------- */
function openModal(id) { const m = $(id); m.classList.remove('hidden'); m.classList.add('flex'); }
function closeModal() { document.querySelectorAll('.modal').forEach((m) => { m.classList.add('hidden'); m.classList.remove('flex'); }); }
document.querySelectorAll('.open-modal').forEach((b) => b.addEventListener('click', () => openModal(b.dataset.goto)));
document.querySelectorAll('.close-modal').forEach((b) => b.addEventListener('click', closeModal));
document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(); }));

/* --------------------------------- Старт --------------------------------- */
(async () => {
  const res = await window.api.getState();
  applyState(res);
  $('ratesTime').textContent = new Date().toLocaleTimeString('ru-RU');
  showView('dashboard');
})();
