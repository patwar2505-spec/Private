'use strict';

/**
 * Szablony wycen.
 *
 * Wykonawca, który robi dwadzieścia podobnych wycen, nie powinien za każdym razem
 * rozpisywać tego samego. Zapisuje raz gotową wycenę, a przy kolejnym zleceniu
 * wstawia ją jednym kliknięciem.
 *
 * Szablon jest WYŁĄCZNIE podpowiedzią: wypełnia formularz wartościami startowymi,
 * po czym każde pole zostaje zwykłym polem do zmiany. Żadna wycena nie wymaga
 * szablonu i nic nie sprawdza, czy wysłana wycena jest z nim zgodna.
 */

const db = require('./db');

const ITEM_KEYS = [
  'item_group', 'name', 'params', 'qty', 'unit', 'waste_pct',
  'qty_to_buy', 'unit_price', 'total', 'assumptions', 'availability', 'substitute',
];
const VARIANT_KEYS = ['variant', 'price_min', 'price_max', 'is_range', 'scope'];

const pickKeys = (row, keys) => Object.fromEntries(keys.map((k) => [k, row[k] === undefined ? null : row[k]]));

/** Zapisuje istniejącą ofertę jako szablon. Zwraca id szablonu. */
function saveFromOffer(offer, name) {
  const variants = db
    .prepare('SELECT * FROM offer_variants WHERE offer_id = ? ORDER BY sort, id')
    .all(offer.id)
    .map((v) => pickKeys(v, VARIANT_KEYS));
  const items = db
    .prepare('SELECT * FROM offer_items WHERE offer_id = ? ORDER BY sort, id')
    .all(offer.id)
    .map((it) => pickKeys(it, ITEM_KEYS));

  const listing = db.prepare('SELECT category_id FROM listings WHERE id = ?').get(offer.listing_id);

  const info = db
    .prepare(
      `INSERT INTO offer_templates
         (owner_id, name, category_id, estimate_type, term, scope, extra_costs, payload)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      offer.offerer_id,
      name,
      listing ? listing.category_id : null,
      offer.estimate_type || null,
      offer.term || null,
      offer.scope || null,
      offer.extra_costs || null,
      JSON.stringify({ variants, items })
    );
  return info.lastInsertRowid;
}

/** Szablony właściciela; pasujące do kategorii zlecenia idą na górę. */
function listFor(ownerId, categoryId = null) {
  const rows = db
    .prepare('SELECT * FROM offer_templates WHERE owner_id = ? ORDER BY last_used_at DESC, id DESC')
    .all(ownerId);

  let parentId = null;
  if (categoryId) {
    const cat = db.prepare('SELECT parent_id FROM categories WHERE id = ?').get(categoryId);
    parentId = cat ? cat.parent_id : null;
  }

  return rows
    .map((t) => {
      const payload = parse(t.payload);
      return {
        ...t,
        item_count: payload.items.length,
        variant_count: payload.variants.length,
        category_path: t.category_id ? pathOf(t.category_id) : null,
        fits: categoryId
          ? t.category_id === Number(categoryId) || (parentId !== null && t.category_id === parentId)
          : false,
      };
    })
    .sort((a, b) => Number(b.fits) - Number(a.fits));
}

function get(id, ownerId) {
  const t = db.prepare('SELECT * FROM offer_templates WHERE id = ? AND owner_id = ?').get(id, ownerId);
  if (!t) return null;
  return { ...t, ...parse(t.payload) };
}

function markUsed(id) {
  db.prepare("UPDATE offer_templates SET used_count = used_count + 1, last_used_at = datetime('now') WHERE id = ?").run(id);
}

function remove(id, ownerId) {
  return db.prepare('DELETE FROM offer_templates WHERE id = ? AND owner_id = ?').run(id, ownerId).changes;
}

function parse(json) {
  try {
    const o = JSON.parse(json);
    return { variants: Array.isArray(o.variants) ? o.variants : [], items: Array.isArray(o.items) ? o.items : [] };
  } catch {
    return { variants: [], items: [] };
  }
}

function pathOf(categoryId) {
  const names = [];
  let cur = db.prepare('SELECT id, name, parent_id FROM categories WHERE id = ?').get(categoryId);
  while (cur) {
    names.unshift(cur.name);
    cur = cur.parent_id ? db.prepare('SELECT id, name, parent_id FROM categories WHERE id = ?').get(cur.parent_id) : null;
  }
  return names.join(' › ');
}

module.exports = { saveFromOffer, listFor, get, markUsed, remove };
