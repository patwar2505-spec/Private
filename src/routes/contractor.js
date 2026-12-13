'use strict';
const express = require('express');
const db = require('../lib/db');
const { requireRole } = require('../lib/auth');
const { upload } = require('../lib/upload');
const access = require('../lib/access');
const notify = require('../lib/notify');
const repo = require('../lib/repo');
const { formatArea } = require('../lib/geo');

const router = express.Router();
router.use(requireRole('contractor'));

const VARIANT_LABELS = {
  labor_materials: 'Robocizna z moimi materiałami',
  labor_only: 'Sama robocizna (materiały kupuje klient)',
  material_supply: 'Dostawa materiałów',
};

/** Zlecenie dostępne dla tego wykonawcy albo 403 (pkt 2, 14). */
function visibleListingOr403(req, res) {
  const listing = repo.getListing(req.params.id);
  if (!listing) {
    res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Takie zlecenie nie istnieje.' });
    return null;
  }
  if (!access.canViewListing(req.user, listing)) {
    res.status(403).render('error', {
      title: 'Brak dostępu', code: 403,
      message: 'To zlecenie jest poza Twoim obszarem lub kategoriami, albo nie jest już otwarte.',
    });
    return null;
  }
  return listing;
}

// ---------- Zlecenia wystawione na platformie ----------
// Widzi je każde zarejestrowane konto wykonawcy. Kategorie i promień z profilu
// ustawiają domyślny widok i decydują o powiadomieniach (pkt 5), nie o dostępie.
router.get('/', (req, res) => {
  const profile = db.prepare('SELECT * FROM profiles WHERE user_id = ?').get(req.user.id);
  const scope = req.query.widok === 'wszystkie' ? 'all' : 'matched';

  const listings = repo.listingsForProvider(req.user, {
    kind: 'work',
    scope,
    categoryId: req.query.kategoria || null,
    city: req.query.miasto || null,
    maxKm: req.query.promien || null,
  });

  res.render('contractor/dashboard', {
    title: scope === 'all' ? 'Wszystkie zlecenia' : 'Zlecenia dopasowane do mnie',
    profile,
    area: profile ? formatArea(profile.city, profile.radius_km) : null,
    listings,
    scope,
    filters: {
      kategoria: req.query.kategoria || '',
      miasto: req.query.miasto || '',
      promien: req.query.promien || '',
    },
    matchedCount: repo.matchedCount(req.user, 'work'),
    totalCount: repo.listingsForProvider(req.user, { kind: 'work', scope: 'all' }).length,
    cats: repo.categoryTree('work'),
    cities: db.prepare('SELECT DISTINCT city FROM listings ORDER BY city').all().map((c) => c.city),
    pendingInvites: db
      .prepare("SELECT COUNT(*) c FROM invitations WHERE contractor_id = ? AND status = 'sent'")
      .get(req.user.id).c,
  });
});

// ---------- Zaproszenia do wyceny ----------
router.get('/zaproszenia', (req, res) => {
  const rows = db
    .prepare(
      `SELECT i.*, l.title, l.city, l.status AS listing_status, l.category_id, l.description
       FROM invitations i JOIN listings l ON l.id = i.listing_id
       WHERE i.contractor_id = ? ORDER BY i.created_at DESC`
    )
    .all(req.user.id)
    .map((r) => ({
      ...r,
      category_path: repo.categoryPath(r.category_id),
      my_offer: db.prepare('SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ?').get(r.listing_id, req.user.id) || null,
    }));
  res.render('contractor/invitations', { title: 'Zaproszenia do wyceny', rows });
});

router.post('/zaproszenia/:id/odrzuc', (req, res) => {
  const inv = db.prepare('SELECT * FROM invitations WHERE id = ? AND contractor_id = ?').get(req.params.id, req.user.id);
  if (!inv) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Nie ma takiego zaproszenia.' });
  db.prepare("UPDATE invitations SET status='declined' WHERE id = ?").run(inv.id);
  res.redirect('/wykonawca/zaproszenia?ok=' + encodeURIComponent('Zaproszenie odrzucone.'));
});

// ---------- Szczegóły zlecenia (bez adresu i danych klienta) ----------
router.get('/zlecenia/:id', (req, res) => {
  const listing = visibleListingOr403(req, res);
  if (!listing) return;
  const detail = repo.listingWithDetails(listing.id);

  res.render('contractor/listing', {
    title: detail.title,
    listing: detail,
    myOffer: db.prepare('SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ? ORDER BY version DESC').get(listing.id, req.user.id) || null,
    invitation: db.prepare('SELECT * FROM invitations WHERE listing_id = ? AND contractor_id = ?').get(listing.id, req.user.id) || null,
    competitorCount: db.prepare("SELECT COUNT(*) c FROM offers WHERE listing_id = ? AND offer_kind='work' AND status='pending'").get(listing.id).c,
  });
});

// ---------- Formularz wyceny (pkt 7) ----------
router.get('/zlecenia/:id/wycena', (req, res) => {
  const listing = visibleListingOr403(req, res);
  if (!listing) return;
  const existing = db.prepare('SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ? AND status IN (\'pending\',\'accepted\')').get(listing.id, req.user.id);
  if (existing && req.query.aktualizacja !== '1') {
    return res.redirect(`/wykonawca/oferty/${existing.id}?ok=` + encodeURIComponent('Masz już wycenę do tego zlecenia. Możesz wystawić zaktualizowaną wersję.'));
  }

  res.render('contractor/offer-form', {
    title: 'Nowa wycena',
    listing: repo.listingWithDetails(listing.id),
    variantLabels: VARIANT_LABELS,
    gallery: db.prepare('SELECT * FROM photos WHERE gallery_user = ? AND is_hidden = 0 ORDER BY id DESC').all(req.user.id),
    parentOffer: req.query.aktualizacja === '1' && existing ? existing : null,
    error: null,
  });
});

function parseItems(body) {
  const names = [].concat(body.item_name || []);
  const items = [];
  names.forEach((name, i) => {
    if (!String(name || '').trim()) return;
    const pick = (key) => {
      const arr = [].concat(body[key] || []);
      const v = arr[i];
      return v === undefined || v === '' ? null : v;
    };
    const qty = pick('item_qty') === null ? null : Number(pick('item_qty'));
    const waste = pick('item_waste') === null ? null : Number(pick('item_waste'));
    const unitPrice = pick('item_price') === null ? null : Number(pick('item_price'));
    const tbd = [].concat(body.item_tbd || []).includes(String(i));
    const qtyToBuy = qty !== null && waste !== null ? Math.round(qty * (1 + waste / 100) * 100) / 100 : null;
    const total = qty !== null && unitPrice !== null ? Math.round(qty * unitPrice * 100) / 100 : null;
    items.push({
      item_group: pick('item_group') || 'labor',
      name: String(name).trim(),
      params: pick('item_params'),
      qty, unit: pick('item_unit'), waste_pct: waste, qty_to_buy: qtyToBuy,
      unit_price: unitPrice, total,
      assumptions: pick('item_assumptions'),
      availability: pick('item_availability'),
      substitute: pick('item_substitute'),
      tbd_after_measurement: tbd ? 1 : 0,
      sort: i,
    });
  });
  return items;
}

router.post('/zlecenia/:id/wycena', upload.array('offer_photos', 6), (req, res) => {
  const listing = visibleListingOr403(req, res);
  if (!listing) return;

  const variantsWanted = [].concat(req.body.variant || []).filter((v) => VARIANT_LABELS[v]);
  const fail = (error) =>
    res.status(400).render('contractor/offer-form', {
      title: 'Nowa wycena', listing: repo.listingWithDetails(listing.id), variantLabels: VARIANT_LABELS,
      gallery: db.prepare('SELECT * FROM photos WHERE gallery_user = ? AND is_hidden = 0 ORDER BY id DESC').all(req.user.id),
      parentOffer: null, error,
    });

  if (!variantsWanted.length) return fail('Wybierz co najmniej jeden wariant wyceny.');

  // Walidacja cen per wariant — przy wariancie "sama robocizna" cena materiałów bywa nieznana,
  // ale cena robocizny musi być podana albo oznaczona jako widełki.
  for (const v of variantsWanted) {
    const min = req.body[`price_min_${v}`];
    if (!min && !req.body[`range_${v}`]) return fail(`Podaj cenę dla wariantu: ${VARIANT_LABELS[v]}.`);
  }

  const parentId = req.body.parent_offer_id ? Number(req.body.parent_offer_id) : null;
  const parent = parentId
    ? db.prepare('SELECT * FROM offers WHERE id = ? AND offerer_id = ?').get(parentId, req.user.id)
    : null;

  const items = parseItems(req.body);
  const number = parent ? `${parent.number.split('-')[0]}-w${(parent.version || 1) + 1}` : repo.nextOfferNumber('work');
  const invitation = db.prepare('SELECT * FROM invitations WHERE listing_id = ? AND contractor_id = ?').get(listing.id, req.user.id);

  const offerId = db.transaction(() => {
    if (parent) {
      db.prepare("UPDATE offers SET status='superseded' WHERE id = ?").run(parent.id);
    }
    const info = db
      .prepare(
        `INSERT INTO offers
           (number, listing_id, offerer_id, offer_kind, estimate_type, term, valid_until, scope,
            extra_costs, status, version, parent_offer_id, from_invitation)
         VALUES (?, ?, ?, 'work', ?, ?, ?, ?, ?, 'pending', ?, ?, ?)`
      )
      .run(
        number, listing.id, req.user.id,
        req.body.estimate_type === 'koncowa' ? 'koncowa' : 'orientacyjna',
        (req.body.term || '').trim() || null,
        (req.body.valid_until || '').trim() || null,
        (req.body.scope || '').trim() || null,
        (req.body.extra_costs || '').trim() || null,
        parent ? (parent.version || 1) + 1 : 1,
        parent ? parent.id : null,
        invitation ? 1 : 0
      );
    const id = info.lastInsertRowid;

    const insVariant = db.prepare(
      'INSERT INTO offer_variants (offer_id, variant, price_min, price_max, is_range, scope, sort) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    variantsWanted.forEach((v, i) => {
      const isRange = req.body[`range_${v}`] ? 1 : 0;
      insVariant.run(
        id, v,
        req.body[`price_min_${v}`] ? Number(req.body[`price_min_${v}`]) : null,
        isRange && req.body[`price_max_${v}`] ? Number(req.body[`price_max_${v}`]) : null,
        isRange,
        (req.body[`scope_${v}`] || '').trim() || null,
        i
      );
    });

    const insItem = db.prepare(
      `INSERT INTO offer_items (offer_id, item_group, name, params, qty, unit, waste_pct, qty_to_buy,
         unit_price, total, assumptions, availability, substitute, tbd_after_measurement, sort)
       VALUES (@offer_id, @item_group, @name, @params, @qty, @unit, @waste_pct, @qty_to_buy,
         @unit_price, @total, @assumptions, @availability, @substitute, @tbd_after_measurement, @sort)`
    );
    items.forEach((it) => insItem.run({ ...it, offer_id: id }));

    // Zdjęcia realizacji dołączone do oferty
    const insPhoto = db.prepare('INSERT INTO photos (offer_id, stored_name, original_name, mime, caption) VALUES (?, ?, ?, ?, ?)');
    for (const f of req.files || []) insPhoto.run(id, f.filename, f.originalname, f.mimetype, 'Realizacja dołączona do oferty');
    for (const gid of [].concat(req.body.gallery_photo || [])) {
      const g = db.prepare('SELECT * FROM photos WHERE id = ? AND gallery_user = ?').get(gid, req.user.id);
      if (g) insPhoto.run(id, g.stored_name, g.original_name, g.mime, g.caption || 'Podobna realizacja');
    }

    if (invitation) db.prepare("UPDATE invitations SET status='offered' WHERE id = ?").run(invitation.id);
    return id;
  })();

  notify.notify(
    listing.client_id, 'new_offer', 'Nowa wycena do Twojego zlecenia',
    `${listing.title} — oferta ${number}`, `/klient/oferty/${offerId}`
  );

  res.redirect(`/wykonawca/oferty/${offerId}?ok=` + encodeURIComponent(parent ? 'Zaktualizowana wersja wysłana do zatwierdzenia.' : 'Wycena wysłana do klienta.'));
});

// ---------- Moje wyceny ----------
router.get('/oferty', (req, res) => {
  const rows = db
    .prepare(
      `SELECT o.*, l.title AS listing_title, l.city, l.client_id
       FROM offers o JOIN listings l ON l.id = o.listing_id
       WHERE o.offerer_id = ? ORDER BY o.created_at DESC`
    )
    .all(req.user.id);
  res.render('contractor/offers', { title: 'Moje wyceny', rows });
});

router.get('/oferty/:id', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka oferta nie istnieje.' });
  if (!access.canViewOffer(req.user, offer)) {
    return res.status(403).render('error', {
      title: 'Brak dostępu', code: 403, message: 'To cudza wycena. Masz dostęp wyłącznie do własnych ofert.',
    });
  }
  const listing = repo.listingWithDetails(offer.listing_id);
  const client = db.prepare('SELECT * FROM users WHERE id = ?').get(listing.client_id);
  const contactVisible = access.canSeeContact(req.user, offer);

  res.render('offer-detail', {
    title: `Oferta ${offer.number}`,
    offer: { ...offer, offerer_label: 'Twoja oferta', offerer_id_visible: true, contact_visible: contactVisible },
    listing,
    variants: repo.offerVariants(offer.id),
    items: repo.offerItems(offer.id),
    photos: db.prepare('SELECT * FROM photos WHERE offer_id = ? AND is_hidden = 0').all(offer.id),
    rating: repo.ratingFor(req.user.id),
    versions: db.prepare('SELECT * FROM offers WHERE parent_offer_id = ? OR id = ? ORDER BY version').all(offer.parent_offer_id || offer.id, offer.parent_offer_id || offer.id),
    canReview: false,
    review: db.prepare('SELECT * FROM reviews WHERE offer_id = ?').get(offer.id) || null,
    rejectReasons: [],
    viewerIsClient: false,
    clientContact: contactVisible ? client : null,
  });
});

// ---------- Profil, obszar działania i galeria (pkt 5, 6) ----------
router.get('/profil', (req, res) => {
  res.render('contractor/profile', {
    title: 'Mój profil',
    profile: repo.profileOf(req.user.id),
    cities: db.prepare('SELECT * FROM cities ORDER BY name').all(),
    cats: repo.categoryTree('work'),
    myCats: repo.profileCategoryIds(req.user.id),
    gallery: db.prepare('SELECT * FROM photos WHERE gallery_user = ? AND is_hidden = 0 ORDER BY id DESC').all(req.user.id),
    rating: repo.ratingFor(req.user.id),
    reviews: repo.reviewsFor(req.user.id),
  });
});

router.post('/profil', (req, res) => {
  const city = db.prepare('SELECT * FROM cities WHERE name = ?').get(req.body.city);
  const radius = Math.max(1, Math.min(500, parseInt(req.body.radius_km, 10) || 30));
  db.prepare(
    `UPDATE profiles SET display_name = ?, entity_type = ?, nip = ?, description = ?,
       city = COALESCE(?, city), lat = COALESCE(?, lat), lon = COALESCE(?, lon),
       radius_km = ?, alerts_on = ?, updated_at = datetime('now')
     WHERE user_id = ?`
  ).run(
    (req.body.display_name || '').trim() || 'Profil',
    req.body.entity_type === 'person' ? 'person' : 'company',
    (req.body.nip || '').trim() || null,
    (req.body.description || '').trim() || null,
    city ? city.name : null, city ? city.lat : null, city ? city.lon : null,
    radius, req.body.alerts_on ? 1 : 0, req.user.id
  );

  const cats = [].concat(req.body.categories || []).map(Number).filter(Boolean);
  db.transaction(() => {
    db.prepare('DELETE FROM profile_categories WHERE user_id = ?').run(req.user.id);
    const ins = db.prepare('INSERT OR IGNORE INTO profile_categories (user_id, category_id) VALUES (?, ?)');
    cats.forEach((c) => ins.run(req.user.id, c));
  })();

  res.redirect('/wykonawca/profil?ok=' + encodeURIComponent('Profil i obszar działania zapisane.'));
});

router.post('/profil/galeria', upload.array('gallery', 10), (req, res) => {
  const ins = db.prepare('INSERT INTO photos (gallery_user, stored_name, original_name, mime, caption) VALUES (?, ?, ?, ?, ?)');
  for (const f of req.files || []) ins.run(req.user.id, f.filename, f.originalname, f.mimetype, (req.body.caption || '').trim() || null);
  res.redirect('/wykonawca/profil?ok=' + encodeURIComponent('Zdjęcia dodane do galerii realizacji.'));
});

router.post('/profil/galeria/:id/usun', (req, res) => {
  db.prepare('DELETE FROM photos WHERE id = ? AND gallery_user = ?').run(req.params.id, req.user.id);
  res.redirect('/wykonawca/profil?ok=' + encodeURIComponent('Zdjęcie usunięte.'));
});

module.exports = router;
