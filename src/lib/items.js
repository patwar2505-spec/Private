'use strict';

/**
 * Rozpiska pozycji wyceny.
 *
 * Zasada: liczby wpisane przez wykonawcę lub hurtownię są ważniejsze niż nasz wzór.
 * Kalkulator podpowiada ilość do zakupu i wartość, ale jeśli wystawiający wpisze
 * własną liczbę — zapisujemy dokładnie jego liczbę i niczego nie poprawiamy.
 * Nic w tym pliku nie przerywa zapisu wyceny.
 */

const num = (v) => {
  if (v === null || v === undefined || String(v).trim() === '') return null;
  // Przecinek dziesiętny jest u nas naturalniejszy niż kropka.
  const n = Number(String(v).replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

const round2 = (n) => (n === null ? null : Math.round(n * 100) / 100);

/**
 * @param {object} body  ciało formularza
 * @param {object} opts  { group } — wymuszona grupa pozycji (hurtownia: 'material')
 * @returns {Array} pozycje gotowe do zapisu
 */
function parseItems(body, opts = {}) {
  const rows = Math.max(
    ...['item_name', 'item_qty', 'item_price', 'item_total', 'item_buy'].map(
      (k) => [].concat(body[k] || []).length
    ),
    0
  );
  const items = [];

  for (let i = 0; i < rows; i += 1) {
    // Rozpiska bywa kopiowana z arkusza, wiec tniemy do rozsadnej dlugosci.
    // Nie odrzucamy niczego - po prostu nie zapisujemy powiesci w nazwie pozycji.
    const pick = (key, max = 500) => {
      const v = [].concat(body[key] || [])[i];
      if (v === undefined) return null;
      const t = String(v).trim();
      return t === '' ? null : t.slice(0, max);
    };

    const name = pick('item_name', 300);
    const qty = num(pick('item_qty'));
    const waste = num(pick('item_waste'));
    const unitPrice = num(pick('item_price'));
    const typedBuy = num(pick('item_buy'));
    const typedTotal = num(pick('item_total'));
    const params = pick('item_params', 300);

    // Pusty wiersz pomijamy po cichu — nie jest błędem.
    if (!name && qty === null && unitPrice === null && typedTotal === null && typedBuy === null && !params) continue;

    // Wzór jest tylko zapasem, gdy nikt nie wpisał własnej liczby.
    const computedBuy = qty !== null && waste !== null ? round2(qty * (1 + waste / 100)) : null;
    const computedTotal = qty !== null && unitPrice !== null ? round2(qty * unitPrice) : null;

    items.push({
      item_group: opts.group || pick('item_group') || 'labor',
      name: name || `Pozycja ${i + 1}`,
      params,
      qty,
      unit: pick('item_unit'),
      waste_pct: waste,
      qty_to_buy: typedBuy !== null ? typedBuy : computedBuy,
      unit_price: unitPrice,
      total: typedTotal !== null ? typedTotal : computedTotal,
      assumptions: pick('item_assumptions'),
      availability: pick('item_availability'),
      substitute: pick('item_substitute'),
      tbd_after_measurement: [].concat(body.item_tbd || []).includes(String(i)) ? 1 : 0,
      sort: i,
    });
  }
  return items;
}

module.exports = { parseItems, num, round2 };
