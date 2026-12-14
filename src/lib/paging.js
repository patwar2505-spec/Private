'use strict';

/**
 * Dzielenie długich list na strony.
 *
 * Bez tego tablica wykonawcy przy pięciuset zleceniach to 770 kB HTML-a na
 * jednej stronie — na telefonie w terenie, po zasięgu 3G, to kilkanaście sekund
 * ładowania i tyle samo przewijania. Nikt nie przegląda pięciuset ogłoszeń
 * naraz: patrzy na pierwsze dwadzieścia i albo filtruje, albo przechodzi dalej.
 */
const PER_PAGE = 20;

/**
 * @param {Array} rows  wszystkie wiersze, już posortowane i przefiltrowane
 * @param {*} pageParam wartość z adresu (?strona=3)
 * @param {number} perPage
 */
function paginate(rows, pageParam, perPage = PER_PAGE) {
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const asked = Number.parseInt(pageParam, 10);
  const page = Number.isFinite(asked) ? Math.min(Math.max(asked, 1), pages) : 1;
  const from = (page - 1) * perPage;
  const slice = rows.slice(from, from + perPage);

  return {
    rows: slice,
    page,
    pages,
    total,
    perPage,
    from: total ? from + 1 : 0,
    to: from + slice.length,
    hasPrev: page > 1,
    hasNext: page < pages,
  };
}

/** Adres tej samej listy z innym numerem strony, bez gubienia filtrów. */
function pageUrl(basePath, query, page) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) {
    if (k === 'strona') continue;
    if (v === undefined || v === null || v === '' || v === false) continue;
    params.set(k, String(v));
  }
  if (page > 1) params.set('strona', String(page));
  const qs = params.toString();
  return basePath + (qs ? `?${qs}` : '');
}

module.exports = { paginate, pageUrl, PER_PAGE };
