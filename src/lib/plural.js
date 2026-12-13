'use strict';

/**
 * Odmiana liczebników po polsku.
 *
 * „1 zdjęć” to drobiazg, ale czytelnik widzi w tym niechlujstwo, a strona ma
 * być przyjazna. Polski ma trzy formy: pojedynczą (1), mnogą „kilka” (2–4,
 * z wyjątkiem 12–14) i dopełniaczową (reszta).
 */
function plural(n, one, few, many) {
  const abs = Math.abs(Number(n) || 0);
  if (abs === 1) return one;
  const d = abs % 10;
  const t = abs % 100;
  if (d >= 2 && d <= 4 && (t < 12 || t > 14)) return few;
  return many;
}

/** Liczba razem z odmienionym słowem: „1 zdjęcie”, „3 zdjęcia”, „7 zdjęć”. */
const count = (n, one, few, many) => `${n} ${plural(n, one, few, many)}`;

const photos = (n) => count(n, 'zdjęcie', 'zdjęcia', 'zdjęć');
const offers = (n) => count(n, 'wycena', 'wyceny', 'wycen');
const days = (n) => count(n, 'dzień', 'dni', 'dni');
const categories = (n) => count(n, 'kategoria', 'kategorie', 'kategorii');
const opinions = (n) => count(n, 'opinia', 'opinie', 'opinii');

module.exports = { plural, count, photos, offers, days, categories, opinions };
