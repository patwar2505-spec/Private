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
 * Lista zleceń dla wykonawcy albo zapytań materiałowych dla hurtowni.
 *
 * Ogłoszenia są wystawione na platformie — widzi je każde zarejestrowane konto danej roli.
 * Kategorie i promień z profilu nie ograniczają dostępu, tylko ustawiają domyślny widok
 * „dopasowane do mnie" i decydują o powiadomieniach (pkt 5).
 *
 * scope: 'matched' — tylko pasujące do kategorii i obszaru z profilu
 *        'all'     — wszystkie aktualne, z opcjonalnymi filtrami ręcznymi
 */
function listingsForProvider(user, opts = {}) {
  const {
    kind = 'work', scope = 'matched', categoryId = null, city = null,
    maxKm = null, q = null, onlyNew = false, hidden = 'exclude',
  } = opts;

  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(user.id);
  const myCats = profileCategoryIds(user.id);

  const base =
    kind === 'material'
      ? `SELECT * FROM listings WHERE status IN ('open','work_closed') AND wants_materials = 1 AND material_status = 'open'`
      : `SELECT * FROM listings WHERE status = 'open'`;

  const rows = db.prepare(`${base} ORDER BY published_at DESC, id DESC`).all();

  // Wszystko, czego potrzebuje lista, pobieramy raz dla calej tablicy zamiast
  // osobnym zapytaniem na kazde zlecenie. Przy pieciuset zleceniach to roznica
  // miedzy trzema tysiacami zapytan a szescioma.
  const cats = new Map(
    db.prepare('SELECT id, name, parent_id FROM categories').all().map((c) => [c.id, c])
  );
  const pathOf = (id) => {
    const c = cats.get(id);
    if (!c) return '';
    const parent = c.parent_id ? cats.get(c.parent_id) : null;
    return parent ? `${parent.name} › ${c.name}` : c.name;
  };
  const photoCounts = new Map(
    db.prepare('SELECT listing_id, COUNT(*) c FROM photos WHERE is_hidden = 0 AND listing_id IS NOT NULL GROUP BY listing_id')
      .all().map((r) => [r.listing_id, r.c])
  );
  const myOffers = new Map(
    db.prepare('SELECT * FROM offers WHERE offerer_id = ?').all(user.id).map((o) => [o.listing_id, o])
  );
  const hiddenIds = new Set(
    db.prepare('SELECT listing_id FROM hidden_listings WHERE user_id = ?').all(user.id).map((r) => r.listing_id)
  );
  const invitedIds = new Set(
    db.prepare('SELECT listing_id FROM invitations WHERE contractor_id = ?').all(user.id).map((r) => r.listing_id)
  );
  const myCatSet = new Set(myCats);

  const enriched = rows.map((l) => {
    const distance =
      profile && profile.lat !== null ? distanceKm(profile.lat, profile.lon, l.lat, l.lon) : null;
    const cat = cats.get(l.category_id);
    const categoryMatch =
      kind === 'material'
        ? myCats.length > 0
        : !!cat && (myCatSet.has(cat.id) || (cat.parent_id && myCatSet.has(cat.parent_id)));
    const inArea = distance !== null && profile ? distance <= profile.radius_km : false;

    return {
      ...l,
      category_path: pathOf(l.category_id),
      distance_km: distance,
      // Pelna fraza, nie samo "0 km" - wykonawca ma od razu wiedziec, czy to u niego.
      distance_label:
        distance === null ? null : Math.round(distance) === 0 ? 'na miejscu' : `${Math.round(distance)} km od Ciebie`,
      in_area: inArea,
      category_match: categoryMatch,
      matched: inArea && categoryMatch,
      photo_count: photoCounts.get(l.id) || 0,
      my_offer: myOffers.get(l.id) || null,
      hidden_by_me: hiddenIds.has(l.id),
      invited: invitedIds.has(l.id),
    };
  });

  let out = enriched;

  // Zlecenia odrzucone recznie ("tego nie chce") znikaja z kazdego widoku
  // oprocz wlasnej listy ukrytych. To filtr osobisty - ogloszenie zyje dalej.
  if (hidden === 'exclude') out = out.filter((l) => !l.hidden_by_me);
  else if (hidden === 'only') out = out.filter((l) => l.hidden_by_me);

  // "Tylko te, ktorych jeszcze nie wycenilem" - dziala na obu zakladkach,
  // bo wykonawca z czasem ma wycenione pol tablicy i szuka tego, co nowe.
  if (onlyNew) out = out.filter((l) => !l.my_offer);

  // Wyszukiwarka dziala na obu zakladkach - jak na kazdej tablicy ogloszen.
  const phrase = (q || '').trim().toLowerCase();
  if (phrase) {
    out = out.filter((l) =>
      [l.title, l.description, l.city, l.category_path, l.materials_list]
        .filter(Boolean)
        .some((t) => String(t).toLowerCase().includes(phrase))
    );
  }

  if (scope === 'matched') {
    out = out.filter((l) => l.matched);
  } else {
    if (categoryId) {
      const wanted = new Set([Number(categoryId)]);
      db.prepare('SELECT id FROM categories WHERE parent_id = ?').all(categoryId).forEach((r) => wanted.add(r.id));
      out = out.filter((l) => wanted.has(l.category_id));
    }
    if (city) out = out.filter((l) => l.city === city);
    if (maxKm !== null && maxKm !== '' && !Number.isNaN(Number(maxKm))) {
      out = out.filter((l) => l.distance_km !== null && l.distance_km <= Number(maxKm));
    }
    // Najbliższe na górze, zlecenia bez wyliczonej odległości na końcu
    out = out.slice().sort((a, b) => {
      if (a.distance_km === null && b.distance_km === null) return 0;
      if (a.distance_km === null) return 1;
      if (b.distance_km === null) return -1;
      return a.distance_km - b.distance_km;
    });
  }
  return out;
}

/** Ile zleceń wykonawca schował — do etykiety „Ukryte (N)”. */
function hiddenCount(user, kind = 'work') {
  return listingsForProvider(user, { kind, scope: 'all', hidden: 'only' }).length;
}

/** Ile aktualnych zleceń pasuje do profilu — do licznika przy zakładce. */
function matchedCount(user, kind = 'work') {
  return listingsForProvider(user, { kind, scope: 'matched' }).length;
}

/** Kolejny numer oferty, do powołania się w historii (pkt 9). */
function nextOfferNumber(kind) {
  const prefix = kind === 'material' ? 'M' : 'W';
  const year = new Date().getFullYear();
  const like = `${prefix}/${year}/%`;
  const c = db.prepare('SELECT COUNT(*) c FROM offers WHERE number LIKE ?').get(like).c;
  return `${prefix}/${year}/${String(c + 1).padStart(4, '0')}`;
}


/**
 * Kategorie na skróty: najpierw te, w których realnie pojawiają się zlecenia,
 * uzupełnione stałą listą najczęstszych prac. Przy stu kategoriach to ten
 * jeden rząd skrótów decyduje, czy klient w ogóle zacznie.
 */
const POPULAR_FALLBACK = [
  'lazienki', 'malowanie-wnetrz', 'izolacja-ocieplenie', 'fotowoltaika',
  'elektryka', 'pompy-ciepla', 'okna-drzwi-bramy', 'bruk-kostka',
  'pokrycie-dachu', 'wod-kan', 'wykonczenie-pod-klucz', 'montaz-mebli',
];

function popularCategories(limit = 10) {
  const used = db
    .prepare(
      `SELECT c.id, c.name, c.parent_id, c.keywords, COUNT(l.id) n
         FROM categories c JOIN listings l ON l.category_id = c.id
        WHERE c.kind = 'work' AND c.is_active = 1 AND c.parent_id IS NOT NULL
        GROUP BY c.id ORDER BY n DESC LIMIT ?`
    )
    .all(limit);

  const out = [...used];
  const seen = new Set(out.map((c) => c.id));
  for (const slug of POPULAR_FALLBACK) {
    if (out.length >= limit) break;
    const c = db.prepare("SELECT id, name, parent_id, keywords FROM categories WHERE slug = ? AND is_active = 1").get(slug);
    if (c && !seen.has(c.id)) { out.push(c); seen.add(c.id); }
  }

  return out.map((c) => {
    const parent = c.parent_id ? db.prepare('SELECT name FROM categories WHERE id = ?').get(c.parent_id) : null;
    return { id: c.id, name: c.name, keywords: c.keywords || '', parent_name: parent ? parent.name : '' };
  });
}

module.exports = {
  categoryTree, categoryPath, fieldsFor, answersFor, photosFor,
  getListing, listingWithDetails, tipsFor, offersForListing, offerVariants, offerItems,
  ratingFor, reviewsFor, profileOf, profileCategoryIds,
  listingsForProvider, matchedCount, hiddenCount, nextOfferNumber, popularCategories,
};
