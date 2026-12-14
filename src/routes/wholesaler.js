'use strict';
const express = require('express');
const db = require('../lib/db');
const { requireRole } = require('../lib/auth');
const access = require('../lib/access');
const notify = require('../lib/notify');
const repo = require('../lib/repo');
const { clip, LIMITS } = require('../lib/text');
const { parseItems, num, round2 } = require('../lib/items');
const { withdrawOffer } = require('../lib/offer-actions');
const { formatArea } = require('../lib/geo');
const { paginate, pageUrl } = require('../lib/paging');

const router = express.Router();
router.use(requireRole('wholesaler'));

function visibleRequestOr403(req, res) {
  const listing = repo.getListing(req.params.id);
  if (!listing) {
    res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Takie zapytanie nie istnieje.' });
    return null;
  }
  if (!access.canViewListing(req.user, listing)) {
    res.status(403).render('error', {
      title: 'Brak dostępu', code: 403,
      message: 'To zapytanie jest poza Twoim obszarem dostaw albo nie dotyczy materiałów.',
    });
    return null;
  }
  return listing;
}

// ---------- Zapytania materiałowe wystawione na platformie ----------
// Widzi je każda zarejestrowana hurtownia; promień dostaw ustawia domyślny widok
// i decyduje o powiadomieniach (pkt 5, 8).
router.get('/', (req, res) => {
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.user.id);
  const onlyHidden = req.query.widok === 'ukryte';
  const scope = req.query.widok === 'wszystkie' || onlyHidden ? 'all' : 'matched';

  const listings = repo.listingsForProvider(req.user, {
    kind: 'material',
    scope,
    hidden: onlyHidden ? 'only' : 'exclude',
    city: req.query.miasto || null,
    maxKm: req.query.promien || null,
    q: req.query.szukaj || null,
  });

  const pager = paginate(listings, req.query.strona);

  res.render('wholesaler/dashboard', {
    title: onlyHidden ? 'Ukryte zapytania' : scope === 'all' ? 'Wszystkie zapytania' : 'Zapytania w moim obszarze',
    onlyHidden,
    profile,
    area: profile ? formatArea(profile.city, profile.radius_km) : null,
    listings: pager.rows,
    pager,
    pageHref: (n) => pageUrl('/hurtownia', req.query, n),
    scope,
    filters: { miasto: req.query.miasto || '', promien: req.query.promien || '', szukaj: req.query.szukaj || '' },
    matchedCount: repo.matchedCount(req.user, 'material'),
    hiddenCount: repo.hiddenCount(req.user, 'material'),
    totalCount: repo.listingsForProvider(req.user, { kind: 'material', scope: 'all' }).length,
    cities: db.prepare("SELECT DISTINCT city FROM listings WHERE wants_materials = 1 ORDER BY city").all().map((c) => c.city),
  });
});

// "Tego nie chce": osobiste ukrycie zapytania, tak samo jak u wykonawcy.
router.post('/zapytania/:id/ukryj', (req, res) => {
  const listing = visibleRequestOr403(req, res);
  if (!listing) return;
  db.prepare('INSERT OR IGNORE INTO hidden_listings (user_id, listing_id) VALUES (?, ?)').run(req.user.id, listing.id);
  const back = typeof req.body.back === 'string' && req.body.back.startsWith('/hurtownia') ? req.body.back : '/hurtownia';
  res.redirect(
    back + (back.includes('?') ? '&' : '?') + 'tip=' +
      encodeURIComponent(`Zapytanie #${listing.id} schowane. Znajdziesz je pod „Ukryte przeze mnie” i możesz przywrócić.`)
  );
});

router.post('/zapytania/:id/odkryj', (req, res) => {
  db.prepare('DELETE FROM hidden_listings WHERE user_id = ? AND listing_id = ?').run(req.user.id, req.params.id);
  const back = typeof req.body.back === 'string' && req.body.back.startsWith('/hurtownia') ? req.body.back : '/hurtownia?widok=ukryte';
  res.redirect(back + (back.includes('?') ? '&' : '?') + 'ok=' + encodeURIComponent('Zapytanie wróciło na listę.'));
});

router.get('/zapytania/:id', (req, res) => {
  const listing = visibleRequestOr403(req, res);
  if (!listing) return;
  res.render('wholesaler/request', {
    title: 'Zapytanie materiałowe',
    listing: repo.listingWithDetails(listing.id),
    myOffer: db.prepare("SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ? AND offer_kind='material' ORDER BY version DESC").get(listing.id, req.user.id) || null,
    competitorCount: db.prepare("SELECT COUNT(*) c FROM offers WHERE listing_id = ? AND offer_kind='material' AND status='pending'").get(listing.id).c,
  });
});

// ---------- Wycena materiałów (pkt 8) ----------
router.get('/zapytania/:id/wycena', (req, res) => {
  const listing = visibleRequestOr403(req, res);
  if (!listing) return;
  // Wycofanego zlecenia nie wycenia sie na nowo. Podglad zostaje dla tych,
  // ktorzy zdazyli zlozyc oferte - ale praca juz nie istnieje.
  if (listing.status === 'cancelled') {
    return res.redirect(
      `/hurtownia/zapytania/${listing.id}?err=` + encodeURIComponent('Klient wycofał to zlecenie — nie da się go już wycenić.')
    );
  }
  const existing = db.prepare("SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ? AND status IN ('pending','accepted')").get(listing.id, req.user.id);
  if (existing && req.query.aktualizacja !== '1') {
    return res.redirect(`/hurtownia/oferty/${existing.id}?ok=` + encodeURIComponent('Masz już wycenę do tego zapytania.'));
  }
  res.render('wholesaler/offer-form', {
    title: 'Wycena materiałów',
    listing: repo.listingWithDetails(listing.id),
    parentOffer: req.query.aktualizacja === '1' && existing ? existing : null,
  });
});

router.post('/zapytania/:id/wycena', (req, res) => {
  const listing = visibleRequestOr403(req, res);
  if (!listing) return;
  // Wycofanego zlecenia nie wycenia sie na nowo. Podglad zostaje dla tych,
  // ktorzy zdazyli zlozyc oferte - ale praca juz nie istnieje.
  if (listing.status === 'cancelled') {
    return res.redirect(
      `/hurtownia/zapytania/${listing.id}?err=` + encodeURIComponent('Klient wycofał to zlecenie — nie da się go już wycenić.')
    );
  }

  // Wycena wychodzi zawsze — także bez rozpisanych pozycji. Hurtownia może podać
  // samą cenę łączną ("komplet materiału na to zlecenie: 9 800 zł") i to wystarczy.
  const parentId = req.body.parent_offer_id ? Number(req.body.parent_offer_id) : null;
  const parent = parentId ? db.prepare('SELECT * FROM offers WHERE id = ? AND offerer_id = ?').get(parentId, req.user.id) : null;
  const number = parent ? `${parent.number.split('-')[0]}-w${(parent.version || 1) + 1}` : repo.nextOfferNumber('material');

  const items = parseItems(req.body, { group: 'material' });

  // Cena łączna wpisana ręcznie wygrywa z sumą pozycji — hurtownia wie lepiej,
  // ile kosztuje komplet (rabaty, pakiety, pozycje gratis).
  const itemsSum = items.reduce((a, it) => a + (it.total || 0), 0);
  const typedTotal = num(req.body.total_price);
  const deliveryCost = num(req.body.delivery_cost);
  const sum = typedTotal !== null ? typedTotal : itemsSum;
  const hasPrice = typedTotal !== null || itemsSum > 0;

  const offerId = db.transaction(() => {
    if (parent) db.prepare("UPDATE offers SET status='superseded' WHERE id = ?").run(parent.id);
    const info = db
      .prepare(
        `INSERT INTO offers
           (number, listing_id, offerer_id, offer_kind, estimate_type, term, valid_until, scope,
            delivery_cost, delivery_term, availability, status, version, parent_offer_id)
         VALUES (?, ?, ?, 'material', ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`
      )
      .run(
        number, listing.id, req.user.id,
        req.body.estimate_type === 'koncowa' ? 'koncowa' : 'orientacyjna',
        clip(req.body.term, LIMITS.term),
        clip(req.body.valid_until, LIMITS.term),
        clip(req.body.scope, LIMITS.scope),
        deliveryCost, clip(req.body.delivery_term, LIMITS.term),
        clip(req.body.availability, LIMITS.note),
        parent ? (parent.version || 1) + 1 : 1, parent ? parent.id : null
      );
    const id = info.lastInsertRowid;

    db.prepare('INSERT INTO offer_variants (offer_id, variant, price_min, is_range, scope) VALUES (?, ?, ?, 0, ?)')
      .run(id, 'material_supply', hasPrice ? round2(sum + (deliveryCost || 0)) : null, 'Materiały z dostawą');

    const insItem = db.prepare(
      `INSERT INTO offer_items (offer_id, item_group, name, params, qty, unit, waste_pct, qty_to_buy,
         unit_price, total, assumptions, availability, substitute, tbd_after_measurement, sort)
       VALUES (@offer_id, @item_group, @name, @params, @qty, @unit, @waste_pct, @qty_to_buy,
         @unit_price, @total, @assumptions, @availability, @substitute, @tbd_after_measurement, @sort)`
    );
    items.forEach((it) => insItem.run({ ...it, offer_id: id }));
    return id;
  })();

  notify.notify(
    listing.client_id, 'new_material_offer', 'Nowa wycena materiałów',
    `${listing.title} — oferta ${number}`, `/klient/oferty/${offerId}`
  );
  const hints = [];
  if (!hasPrice) hints.push('bez ceny klient zobaczy „cena do ustalenia” — dopisz ją w aktualizacji, gdy sprawdzisz stany');
  if (!items.length && typedTotal !== null) hints.push('rozpisane pozycje pomagają klientowi porównać ofertę z inną hurtownią');
  if (!(req.body.delivery_term || '').trim()) hints.push('termin dostawy bywa ważniejszy od ceny');
  // Minus przed cena to prawie na pewno literowka, a nie ryczalt. Nie blokujemy
  // wysylki - tylko mowimy, co klient zobaczy, zeby dalo sie to poprawic.
  const ceny = [req.body.total_price, req.body.delivery_cost]
    .concat(items.map((it) => it.unit_price), items.map((it) => it.total))
    .map((x) => Number(String(x === null || x === undefined ? '' : x).replace(',', '.')))
    .filter((x) => Number.isFinite(x));
  if (ceny.some((v) => v < 0)) hints.push('któraś cena wyszła ujemna — klient zobaczy ją z minusem, sprawdź, czy to nie literówka');
  if (ceny.some((v) => v > 50000000)) hints.push('cena wygląda na wpisaną z przypadkowym zerem — sprawdź rząd wielkości');
  const tip = hints.length ? '&tip=' + encodeURIComponent(hints.join('; ') + '. Wszystko działa też bez tego.') : '';

  res.redirect(
    `/hurtownia/oferty/${offerId}?ok=` + encodeURIComponent('Wycena materiałów wysłana do klienta.') + tip
  );
});

// ---------- Wycofanie wlasnej wyceny ----------
// Status "withdrawn" byl w schemacie od poczatku, ale nie bylo jak go nadac.
router.post('/oferty/:id/wycofaj', (req, res) => {
  const r = withdrawOffer(req.user, req.params.id, req.body.reason);
  if (!r.ok && r.code === 404) {
    return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: r.message });
  }
  const back = `/hurtownia/oferty/${req.params.id}`;
  return res.redirect(back + (r.ok ? '?ok=' : '?err=') + encodeURIComponent(r.message));
});

router.get('/wyceny', (req, res) => {
  const rows = db
    .prepare(
      `SELECT o.*, l.title AS listing_title, l.city FROM offers o
       JOIN listings l ON l.id = o.listing_id
       WHERE o.offerer_id = ? ORDER BY o.created_at DESC`
    )
    .all(req.user.id);
  res.render('wholesaler/offers', { title: 'Moje wyceny', rows });
});

router.get('/oferty/:id', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka oferta nie istnieje.' });
  if (!access.canViewOffer(req.user, offer)) {
    return res.status(403).render('error', { title: 'Brak dostępu', code: 403, message: 'To cudza wycena.' });
  }
  const listing = repo.listingWithDetails(offer.listing_id);
  const contactVisible = access.canSeeContact(req.user, offer);
  res.render('offer-detail', {
    title: `Oferta ${offer.number}`,
    offer: { ...offer, offerer_label: 'Twoja wycena', offerer_id_visible: true, contact_visible: contactVisible },
    listing,
    variants: repo.offerVariants(offer.id),
    items: repo.offerItems(offer.id),
    photos: [],
    rating: repo.ratingFor(req.user.id),
    versions: db.prepare('SELECT * FROM offers WHERE parent_offer_id = ? OR id = ? ORDER BY version').all(offer.parent_offer_id || offer.id, offer.parent_offer_id || offer.id),
    canReview: false,
    review: db.prepare('SELECT * FROM reviews WHERE offer_id = ?').get(offer.id) || null,
    rejectReasons: [],
    viewerIsClient: false,
    clientContact: contactVisible ? db.prepare('SELECT * FROM users WHERE id = ?').get(listing.client_id) : null,
  });
});

// ---------- Ustawienia dostaw (pkt 5, 11) ----------
router.get('/profil', (req, res) => {
  res.render('wholesaler/profile', {
    title: 'Ustawienia hurtowni',
    profile: repo.profileOf(req.user.id),
    cities: db.prepare('SELECT * FROM cities ORDER BY name').all(),
    cats: repo.categoryTree('material'),
    myCats: repo.profileCategoryIds(req.user.id),
    rating: repo.ratingFor(req.user.id),
    reviews: repo.reviewsFor(req.user.id),
  });
});

router.post('/profil', (req, res) => {
  const city = db.prepare('SELECT * FROM cities WHERE name = ?').get(req.body.city);
  const radius = Math.max(1, Math.min(500, parseInt(req.body.radius_km, 10) || 30));
  db.prepare(
    `UPDATE profiles SET display_name = ?, nip = ?, description = ?,
       city = COALESCE(?, city), lat = COALESCE(?, lat), lon = COALESCE(?, lon),
       radius_km = ?, alerts_on = ?, updated_at = datetime('now') WHERE user_id = ?`
  ).run(
    clip(req.body.display_name, LIMITS.name) || 'Hurtownia',
    clip(req.body.nip, LIMITS.term),
    clip(req.body.description, LIMITS.description),
    city ? city.name : null, city ? city.lat : null, city ? city.lon : null,
    radius, req.body.alerts_on ? 1 : 0, req.user.id
  );
  const cats = [].concat(req.body.categories || []).map(Number).filter(Boolean);
  db.transaction(() => {
    db.prepare('DELETE FROM profile_categories WHERE user_id = ?').run(req.user.id);
    const ins = db.prepare('INSERT OR IGNORE INTO profile_categories (user_id, category_id) VALUES (?, ?)');
    cats.forEach((c) => ins.run(req.user.id, c));
  })();
  res.redirect('/hurtownia/profil?ok=' + encodeURIComponent('Ustawienia dostaw zapisane.'));
});

module.exports = router;
