'use strict';

/**
 * Przycinanie tekstu z formularzy do rozsądnej długości.
 *
 * Zasada „nic nie blokuje wysłania” zostaje: nie odrzucamy formularza, nie
 * pokazujemy błędu. Bierzemy tyle, ile ma sens, i na tym koniec. Limity są
 * na tyle wysokie, że normalny użytkownik nigdy ich nie dotknie — chronią
 * przed wklejeniem całej książki albo jednym słowem na 200 000 znaków,
 * które rozpycha każdą listę w serwisie.
 */
const LIMITS = {
  title: 160,
  city: 80,
  description: 8000,
  materials_list: 8000,
  scope: 4000,
  term: 200,
  note: 1000,
  name: 300,
  reason: 1000,
};

/** Przycina i przycina białe znaki; pusty tekst zwraca jako null. */
function clip(value, max = LIMITS.note) {
  const s = String(value === null || value === undefined ? '' : value).trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max) : s;
}

/** To samo, ale zwraca pusty napis zamiast null — do kolumn NOT NULL. */
const clipStr = (value, max) => clip(value, max) || '';

module.exports = { clip, clipStr, LIMITS };
