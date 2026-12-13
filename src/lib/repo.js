'use strict';
// Zapytania wspólne dla panelu klienta, wykonawcy, hurtowni i administratora.
const db = require('./db');
const { distanceKm } = require('./geo');

const categoryTree = (kind = 'work') => {
  const parents = db
    .prepare('SELECT * FROM categories WHERE parent_id IS NULL AND kind = ? AND is_active = 1 ORDER BY sort, name')
    .all(kind);
  return parents.map((p) => ({
    ...p,
    children: db
      .prepare('SELECT * FROM categories WHERE parent_id = ? AND is_active = 1 ORDER BY sort, name')
      .all(p.id),
  }));
};

const categoryPath = (categoryId) => {
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
  if (!cat) return '';
  if (!cat.parent_id) return cat.name;
  const parent = db.prepare('SELECT * FROM categories WHERE id = ?').get(cat.parent_id);
  return parent ? `${parent.name} › ${cat.name}` : cat.name;
};

const fieldsFor = (categoryId) =>
  db.prepare('SELECT * FROM category_fields WHERE category_id = ? ORDER BY sort, id').all(categoryId);

const answersFor = (listingId) =>
  db
    .prepare(
      `SELECT a.*, f.label, f.unit, f.type, f.name AS field_name
       FROM listing_answers a JOIN category_fields f ON f.id = a.field_id
       WHERE a.listing_id = ? AND a.value IS NOT NULL AND a.value <> ''
       ORDER BY f.sort, f.id`
    )
    .all(listingId);

const photosFor = (listingId) =>
  db.prepare('SELECT * FROM photos WHERE listing_id = ? AND is_hidden = 0 ORDER BY id').all(listingId);

const getListing = (id) => db.prepare('SELECT * FROM listings WHERE id = ?').get(id);

const listingWithDetails = (id) => {
  const listing = getListing(id);
  if (!listing) return null;
  return {
    ...listing,
    category_path: categoryPath(listing.category_id),
    answers: answersFor(id),
    photos: photosFor(id),
  };
};

const offersForListing = (listingId, kind) => {
  const sql = kind
    ? `SELECT * FROM offers WHERE listing_id = ? AND offer_kind = ? AND status <> 'superseded' ORDER BY created_at DESC`
    : `SELECT * FROM offers WHERE listing_id = ? AND status <> 'superseded' ORDER BY created_at DESC`;
  return kind ? db.prepare(sql).all(listingId, kind) : db.prepare(sql).all(listingId);
};

const offerVariants = (offerId) =>
  db.prepare('SELECT * FROM offer_variants WHERE offer_id = ? ORDER BY sort, id').all(offerId);

const offerItems = (offerId) =>
  db.prepare('SELECT * FROM offer_items WHERE offer_id = ? ORDER BY sort, id').all(offerId);

/**
 * Podpowiedzi dla klienta przy wystawianiu zlecenia w danej kategorii.
 * Kategoria bez własnych podpowiedzi dziedziczy je po kategorii nadrzędnej.
 */
function tipsFor(categoryId) {
  const empty = { measure: [], photo: [], question: [], warning: [], template: null, source: null, inherited: false };
  const cat = db.prepare('SELECT * FROM categories WHERE id = ?').get(categoryId);
  if (!cat) return empty;

  const load = (id) => db.prepare('SELECT * FROM category_tips WHERE category_id = ? ORDER BY sort, id').all(id);
  const own = load(cat.id);
  const parent = cat.parent_id ? db.prepare('SELECT * FROM categories WHERE id = ?').get(cat.parent_id) : null;
  const fromParent = parent ? load(parent.id) : [];

  if (own.length === 0 && fromParent.length === 0) return empty;

  // Sekcja z podkategorii ma pierwszeństwo; sekcje, których podkategoria nie ma, biorą się z kategorii nadrzędnej.
  let inherited = false;
  const pick = (type) => {
    const mine = own.filter((r) => r.tip_type === type).map((r) => r.text);
    if (mine.length) return mine;
    const theirs = fromParent.filter((r) => r.tip_type === type).map((r) => r.text);
    if (theirs.length) inherited = true;
    return theirs;
  };

  const result = {
    measure: pick('measure'),
    photo: pick('photo'),
    question: pick('question'),
    warning: pick('warning'),
    template: (pick('template')[0] || null),
    source: parent && inherited ? parent.name : cat.name,
    inherited: false,
  };
  result.inherited = inherited && own.length === 0;
  return result;
}

/** Średnia ocen i liczba opinii wykonawcy lub hurtowni (pkt 10). */
const ratingFor = (userId) => {
  const r = db
    .prepare(
      `SELECT ROUND(AVG(rating), 1) AS avg_rating, COUNT(*) AS count
       FROM reviews WHERE target_id = ? AND is_hidden = 0`
    )
    .get(userId);
  return { avg: r.avg_rating, count: r.count };
};

const reviewsFor = (userId) =>
  db
    .prepare(
      `SELECT r.*, u.full_name AS author_name, o.number AS offer_number
       FROM reviews r
       JOIN users u ON u.id = r.author_id
       JOIN offers o ON o.id = r.offer_id
       WHERE r.target_id = ? AND r.is_hidden = 0
       ORDER BY r.created_at DESC`
    )
    .all(userId);

const profileOf = (userId) =>
  db
    .prepare('SELECT u.id, u.full_name, u.email, u.phone, u.role, p.* FROM users u LEFT JOIN profiles p ON p.user_id = u.id WHERE u.id = ?')
    .get(userId);

const profileCategoryIds = (userId) =>
  db.prepare('SELECT category_id FROM profile_categories WHERE user_id = ?').all(userId).map((r) => r.category_id);

/**
 * Aktualne zlecenia dopasowane do konta wykonawcy albo zapytania materiałowe dla hurtowni (pkt 5).
 * tempRadius pozwala tymczasowo poszerzyć wyszukiwanie bez zmiany ustawień alertów.
 */
function matchingListings(user, { tempRadius = null, categoryId = null, kind = 'work' } = {}) {
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
  if (!profile || profile.lat === null) return [];
  const radius = tempRadius !== null && tempRadius !== '' ? Number(tempRadius) : profile.radius_km;
  const cats = profileCategoryIds(user.id);

  const base =
    kind === 'material'
      ? `SELECT * FROM listings WHERE status IN ('open','work_closed') AND wants_materials = 1 AND material_status = 'open'`
      : `SELECT * FROM listings WHERE status = 'open'`;

  const rows = db.prepare(`${base} ORDER BY published_at DESC, id DESC`).all();

  return rows
    .map((l) => ({ ...l, distance_km: distanceKm(profile.lat, profile.lon, l.lat, l.lon) }))
    .filter((l) => l.distance_km !== null && l.distance_km <= radius)
    .filter((l) => {
      if (categoryId) return Number(l.category_id) === Number(categoryId);
      if (kind === 'material') return true; // hurtownia filtruje po kategoriach materiałowych ręcznie
      const cat = db.prepare('SELECT id, parent_id FROM categories WHERE id = ?').get(l.category_id);
      return cats.includes(cat.id) || (cat.parent_id && cats.includes(cat.parent_id));
    })
    .map((l) => ({
      ...l,
      category_path: categoryPath(l.category_id),
      photo_count: db.prepare('SELECT COUNT(*) c FROM photos WHERE listing_id = ? AND is_hidden = 0').get(l.id).c,
      my_offer: db.prepare('SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ?').get(l.id, user.id) || null,
      distance_label: `${Math.round(l.distance_km)} km`,
    }));
}

/** Kolejny numer oferty, do powołania się w historii (pkt 9). */
function nextOfferNumber(kind) {
  const prefix = kind === 'material' ? 'M' : 'W';
  const year = new Date().getFullYear();
  const like = `${prefix}/${year}/%`;
  const c = db.prepare('SELECT COUNT(*) c FROM offers WHERE number LIKE ?').get(like).c;
  return `${prefix}/${year}/${String(c + 1).padStart(4, '0')}`;
}

module.exports = {
  categoryTree, categoryPath, fieldsFor, answersFor, photosFor,
  getListing, listingWithDetails, tipsFor, offersForListing, offerVariants, offerItems,
  ratingFor, reviewsFor, profileOf, profileCategoryIds,
  matchingListings, nextOfferNumber,
};
