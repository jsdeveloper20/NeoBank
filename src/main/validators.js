// Валидация реквизитов получателей: банковские карты (номер + LUHN),
// SWIFT-адреса, криптокошельки (BTC / ETH / TRON / USDT TRC20).

/* ------------------------------- Банковская карта ------------------------- */
function normalizeCard(input) {
  return String(input || '').replace(/[\s-]/g, '');
}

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

function validateCard(input) {
  const n = normalizeCard(input);
  if (!n) return { ok: false, error: 'Укажите номер карты получателя' };
  if (!/^\d{13,19}$/.test(n)) return { ok: false, error: `Номер карты должен содержать 13–19 цифр (сейчас ${n.length})` };
  if (!luhnValid(n)) return { ok: false, error: 'Номер карты не проходит проверку Луна — проверьте цифры' };
  const brand =
    /^4/.test(n) ? 'Visa' :
    /^(5[1-5]|2[2-7])/.test(n) ? 'Mastercard' :
    /^220/.test(n) ? 'Мир' :
    /^3[47]/.test(n) ? 'Amex' : 'карта';
  return { ok: true, kind: 'card', value: n, brand, masked: '•••• ' + n.slice(-4) };
}

/* ---------------------------------- SWIFT --------------------------------- */
function validateSwift(code) {
  const c = String(code || '').trim().toUpperCase();
  if (!c) return { ok: false, error: 'Укажите BIC/SWIFT банка' };
  if (!/^[A-Z]{6}[0-9A-Z]{2}([0-9A-Z]{3})?$/.test(c)) {
    return { ok: false, error: 'SWIFT: 8 или 11 символов, например ABNARUMM' };
  }
  return { ok: true, value: c };
}

/* ------------------------------ Кошельки крипты --------------------------- */
const BECH32 = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

function btcAddressValid(addr) {
  // Legacy P2PKH/P2SH
  if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(addr)) return true;
  // Bech32 / bech32m (bc1...)
  if (/^bc1[ac-hj-np-z02-9]{11,71}$/i.test(addr)) {
    const lower = addr.toLowerCase(), upper = addr.toUpperCase();
    if (addr !== lower && addr !== upper) return false; // смешанный регистр недопустим
    return true; // упрощённая проверка чексуммы bech32 оставлена как форматная
  }
  return false;
}

function ethAddressValid(addr) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(addr)) return false;
  // Точную EIP-55 keccak-чексумму в демо не проверяем — принимаем любой hex-адрес
  return true;
}

function tronAddressValid(addr) {
  // Base58 T-адрес длиной 34 символа
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr);
}

function validateCryptoAddress(cur, addr) {
  const a = String(addr || '').trim();
  if (!a) return { ok: false, error: 'Укажите адрес криптокошелька получателя' };
  switch (cur) {
    case 'BTC':
      if (!btcAddressValid(a)) return { ok: false, error: 'Некорректный BTC-адрес (ожидается 1…/3…/bc1…)' };
      return { ok: true, kind: 'crypto', network: 'Bitcoin', value: a };
    case 'ETH':
      if (!ethAddressValid(a)) return { ok: false, error: 'Некорректный ETH-адрес (ожидается 0x + 40 hex-символов)' };
      return { ok: true, kind: 'crypto', network: 'Ethereum (ERC-20)', value: a };
    case 'USDT':
      if (tronAddressValid(a)) return { ok: true, kind: 'crypto', network: 'TRON (TRC-20)', value: a };
      if (ethAddressValid(a)) return { ok: true, kind: 'crypto', network: 'Ethereum (ERC-20)', value: a };
      return { ok: false, error: 'Некорректный USDT-адрес: ожидается TRC-20 (T…) или ERC-20 (0x…)' };
    default:
      return { ok: false, error: `Неизвестная криптовалюта: ${cur}` };
  }
}

/* ---------------------------- Формат для отображения ---------------------- */
function prettyCard(n) {
  return normalizeCard(n).replace(/(\d{4})(?=\d)/g, '$1 ');
}

module.exports = { normalizeCard, luhnValid, validateCard, validateSwift, validateCryptoAddress, prettyCard };
