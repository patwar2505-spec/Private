'use strict';

/**
 * Prosty licznik nieudanych logowań.
 *
 * Bez tego hasło do konta klienta można zgadywać w tempie kilkudziesięciu prób
 * na sekundę — sprawdziłem, dwanaście poszło w 0,4 sekundy. Nie chodzi o to,
 * żeby utrudnić życie komuś, kto zapomniał hasła: pierwsze próby przechodzą bez
 * zmian, dopiero seria zaczyna być wstrzymywana.
 *
 * Trzymamy to w pamięci procesu: wystarczy przy jednym serwerze i nie wymaga
 * dodatkowej usługi. Przy kilku instancjach trzeba będzie wspólnego licznika
 * (Redis albo tabela) — opisane w dokumentacji wdrożenia.
 */
const WINDOW_MS = 15 * 60 * 1000;   // pamiętamy próby z kwadransa
const FREE_TRIES = 5;               // tyle pomyłek bez konsekwencji
const BLOCK_MS = 60 * 1000;         // po przekroczeniu: minuta przerwy

const attempts = new Map(); // klucz -> { count, first, blockedUntil }

function keyFor(email, ip) {
  return `${String(email || '').toLowerCase().trim()}|${ip || ''}`;
}

/** Czy ten e-mail z tego adresu może teraz spróbować? */
function check(email, ip, now = Date.now()) {
  const rec = attempts.get(keyFor(email, ip));
  if (!rec) return { allowed: true };
  if (rec.blockedUntil && rec.blockedUntil > now) {
    return { allowed: false, secondsLeft: Math.ceil((rec.blockedUntil - now) / 1000) };
  }
  return { allowed: true };
}

/** Nieudane logowanie: liczymy i w razie czego wstrzymujemy. */
function fail(email, ip, now = Date.now()) {
  const key = keyFor(email, ip);
  const rec = attempts.get(key);
  if (!rec || now - rec.first > WINDOW_MS) {
    attempts.set(key, { count: 1, first: now, blockedUntil: 0 });
    return;
  }
  rec.count += 1;
  if (rec.count > FREE_TRIES) rec.blockedUntil = now + BLOCK_MS;
}

/** Udane logowanie czyści licznik. */
function succeed(email, ip) {
  attempts.delete(keyFor(email, ip));
}

/** Sprzątanie starych wpisów, żeby mapa nie rosła w nieskończoność. */
function sweep(now = Date.now()) {
  for (const [k, rec] of attempts) {
    if (now - rec.first > WINDOW_MS && (!rec.blockedUntil || rec.blockedUntil < now)) attempts.delete(k);
  }
}

const timer = setInterval(() => sweep(), WINDOW_MS);
if (timer.unref) timer.unref();

module.exports = { check, fail, succeed, sweep, FREE_TRIES, BLOCK_MS, _attempts: attempts };
