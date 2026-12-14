'use strict';
const express = require('express');
const db = require('../lib/db');
const { requireRole } = require('../lib/auth');
const { upload } = require('../lib/upload');
const access = require('../lib/access');
const notify = require('../lib/notify');
const repo = require('../lib/repo');
const { clip, LIMITS } = require('../lib/text');
const { paginate, pageUrl } = require('../lib/paging');

const router = express.Router();
router.use(requireRole('client'));

/**
 * Tytul nie jest wymagany. Jesli klient go nie wpisze, skladamy go z kategorii
 * i miejscowosci - lepsze to niz blokowanie wystawienia zlecenia.
 */
function autoTitle(category, city) {
  return city ? `${category.name} — ${city.name}` : category.name;
}

/**
 * Braki w ogloszeniu NIE blokuja wystawienia. Zbieramy je jako jedna delikatna
 * podpowiedz pokazywana juz na gotowym ogloszeniu.
 */
function listingHints({ city, autoTitled, photoCount, answered, fieldCount, hasDescription }) {
  const h = [];
  if (!city) h.push('wybierz miejscowość, a zlecenie trafi do wykonawców z okolicy i zobaczą odległość');
  if (autoTitled) h.push('tytuł nadaliśmy automatycznie — własny przyciąga więcej wycen');
  if (!photoCount) h.push('dodaj choćby jedno zdjęcie — wykonawcy wyceniają je chętniej');
  if (!hasDescription) h.push('krótki opis własnymi słowami pomaga wykonawcy zrozumieć zakres');
  if (fieldCount && answered < Math.ceil(fieldCount / 2))
    h.push('część pytań została pusta — wykonawca dopyta albo przyjedzie na pomiar');
  return h;
}

const REJECT_REASONS = [
  'Cena przekracza mój budżet',
  'Termin mi nie odpowiada',
  'Zakres mi nie odpowiada',
  'Wybrałem inną ofertę',
  'Prace przełożone',
];

/** Ogłoszenie klienta albo 403/404 — sprawdzane przy każdym wejściu, także z linku. */
function ownListingOr403(req, res) {
  const listing = repo.getListing(req.params.id);
  if (!listing) {
    res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Takie zlecenie nie istnieje.' });
    return null;
  }
  if (!access.ownsListing(req.user, listing)) {
    res.status(403).render('error', {
      title: 'Brak dostępu', code: 403,
      message: 'To zlecenie należy do innego konta. Widzisz wyłącznie własne ogłoszenia i oferty do nich.',
    });
    return null;
  }
  return listing;
}

// ---------- Panel klienta ----------
router.get('/', (req, res) => {
  const all = db
    .prepare(
      `SELECT l.*,
         (SELECT COUNT(*) FROM offers o WHERE o.listing_id = l.id AND o.offer_kind='work' AND o.status='pending') AS work_offers,
         (SELECT COUNT(*) FROM offers o WHERE o.listing_id = l.id AND o.offer_kind='material' AND o.status='pending') AS material_offers,
         (SELECT COUNT(*) FROM offers o WHERE o.listing_id = l.id AND o.status='accepted') AS accepted,
         (SELECT COUNT(*) FROM photos p WHERE p.listing_id = l.id AND p.is_hidden=0) AS photo_count
       FROM listings l WHERE l.client_id = ? ORDER BY l.id DESC`
    )
    .all(req.user.id);

  // Sciezke kategorii doklejamy dopiero do widocznej strony - przy stu
  // zleceniach nie ma sensu liczyc jej dla kazdego wiersza z osobna.
  const pager = paginate(all, req.query.strona);
  const listings = pager.rows.map((l) => ({ ...l, category_path: repo.categoryPath(l.category_id) }));

  res.render('client/dashboard', {
    title: 'Moje zlecenia',
    listings,
    pager,
    pageHref: (n) => pageUrl('/klient', req.query, n),
  });
});

// ---------- Nowe ogłoszenie: wybór kategorii, potem formularz (pkt 4) ----------
router.get('/nowe', (req, res) => {
  const catId = req.query.kategoria;
  if (!catId) {
    return res.render('client/new-category', {
      title: 'Dodaj zlecenie',
      cats: repo.categoryTree('work'),
      popular: repo.popularCategories(10),
    });
  }
  const category = db.prepare('SELECT * FROM categories WHERE id = ? AND is_active = 1').get(catId);
  if (!category) return res.redirect('/klient/nowe');

  res.render('client/new-listing', {
    title: 'Dodaj zlecenie',
    category,
    category_path: repo.categoryPath(category.id),
    fields: repo.fieldsFor(category.id),
    tips: repo.tipsFor(category.id),
    cities: db.prepare('SELECT * FROM cities ORDER BY name').all(),
    values: {},
  });
});

router.post('/nowe', upload.array('photos', 10), (req, res) => {
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.body.category_id);
  if (!category) return res.redirect('/klient/nowe');
  const fields = repo.fieldsFor(category.id);

  // Nic tutaj nie blokuje wystawienia. Brakujace dane uzupelniamy sensownym
  // domyslnym, a klient widzi delikatna podpowiedz juz na gotowym ogloszeniu.
  const city = db.prepare('SELECT * FROM cities WHERE name = ?').get(req.body.city);
  const title = clip(req.body.title, LIMITS.title) || autoTitle(category, city);

  const publish = req.body.action === 'publish';
  const wantsMaterials = req.body.wants_materials ? 1 : 0;

  let answered = 0;
  const listingId = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO listings
           (client_id, category_id, title, description, city, lat, lon, address_private,
            preferred_term, needs_measurement, wants_materials, materials_list, status, material_status, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        req.user.id, category.id, title, clip(req.body.description, LIMITS.description),
        city ? city.name : '', city ? city.lat : null, city ? city.lon : null,
        clip(req.body.address_private, LIMITS.note),
        clip(req.body.preferred_term, LIMITS.term),
        req.body.needs_measurement ? 1 : 0,
        wantsMaterials, clip(req.body.materials_list, LIMITS.materials_list),
        publish ? 'open' : 'draft',
        publish && wantsMaterials ? 'open' : 'none',
        publish ? new Date().toISOString() : null
      );
    const id = info.lastInsertRowid;

    const insAnswer = db.prepare('INSERT INTO listing_answers (listing_id, field_id, value) VALUES (?, ?, ?)');
    for (const f of fields) {
      const v = req.body[`field_${f.id}`];
      if (v !== undefined && String(v).trim() !== '') {
        insAnswer.run(id, f.id, String(v).trim());
        answered += 1;
      }
    }

    const insPhoto = db.prepare(
      'INSERT INTO photos (listing_id, stored_name, original_name, mime) VALUES (?, ?, ?, ?)'
    );
    for (const file of req.files || []) insPhoto.run(id, file.filename, file.originalname, file.mimetype);

    return id;
  })();

  const hints = listingHints({
    city,
    autoTitled: !(req.body.title || '').trim(),
    photoCount: (req.files || []).length,
    answered,
    fieldCount: fields.length,
    hasDescription: Boolean((req.body.description || '').trim()),
  });
  const tip = hints.length ? '&tip=' + encodeURIComponent(hints.join('; ') + '. Wszystko działa też bez tego.') : '';

  if (publish) {
    const listing = repo.getListing(listingId);
    const n1 = notify.notifyNewListing(listing);
    const n2 = notify.notifyNewMaterialRequest(listing);
    return res.redirect(
      `/klient/zlecenia/${listingId}?ok=` +
        encodeURIComponent(
          `Zlecenie jest już wystawione i widoczne dla wykonawców. Powiadomienie dostało ${n1} z okolicy` +
            `${wantsMaterials ? ` i ${n2} hurtowni` : ''}.`
        ) + tip
    );
  }
  res.redirect(
    `/klient/zlecenia/${listingId}?ok=` +
      encodeURIComponent('Szkic zapisany. Możesz go opublikować, gdy będzie gotowy.') + tip
  );
});

/**
 * Podgląd zasięgu: zlecenie zobaczy każdy zarejestrowany wykonawca, ale powiadomienie
 * dostaną tylko ci z pasującą kategorią i obszarem. Ta liczba mówi klientowi,
 * ilu wykonawców dowie się o zleceniu od razu. Liczona regułami faktycznej wysyłki.
 */
router.get('/zasieg', (req, res) => {
  const city = db.prepare('SELECT * FROM cities WHERE name = ?').get(req.query.miasto);
  const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(req.query.kategoria);
  if (!city || !category) return res.json({ contractors: 0, wholesalers: 0, ready: false });

  const probe = { id: 0, category_id: category.id, lat: city.lat, lon: city.lon, wants_materials: 1 };
  res.json({
    ready: true,
    city: city.name,
    contractors: notify.matchingAccounts(probe, 'contractor').length,
    wholesalers: notify.matchingAccounts(probe, 'wholesaler').length,
  });
});

// ---------- Szczegóły zlecenia ----------
router.get('/zlecenia/:id', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;

  const detail = repo.listingWithDetails(listing.id);
  const workOffers = repo.offersForListing(listing.id, 'work').map((o) => access.presentOffer(req.user, o));
  const materialOffers = repo.offersForListing(listing.id, 'material').map((o) => access.presentOffer(req.user, o));

  const withExtras = (o) => ({
    ...o,
    variants: repo.offerVariants(o.id),
    rating: repo.ratingFor(o.offerer_id),
    can_review: access.canReview(req.user, o),
    review: db.prepare('SELECT * FROM reviews WHERE offer_id = ?').get(o.id) || null,
    history: db.prepare("SELECT * FROM offers WHERE parent_offer_id = ? OR (id = ? AND version > 1)").all(o.id, o.id),
  });

  res.render('client/listing', {
    title: detail.title,
    listing: detail,
    tips: repo.tipsFor(listing.category_id),
    workOffers: workOffers.map(withExtras),
    materialOffers: materialOffers.map(withExtras),
    invitations: db
      .prepare(
        `SELECT i.*, p.display_name, p.entity_type, p.city
         FROM invitations i JOIN profiles p ON p.user_id = i.contractor_id
         WHERE i.listing_id = ? ORDER BY i.created_at DESC`
      )
      .all(listing.id),
    rejectReasons: REJECT_REASONS,
  });
});

router.post('/zlecenia/:id/publikuj', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;
  if (listing.status !== 'draft') return res.redirect(`/klient/zlecenia/${listing.id}`);

  db.prepare(
    `UPDATE listings SET status='open', material_status = CASE WHEN wants_materials=1 THEN 'open' ELSE 'none' END,
       published_at = ? WHERE id = ?`
  ).run(new Date().toISOString(), listing.id);

  const fresh = repo.getListing(listing.id);
  const n1 = notify.notifyNewListing(fresh);
  const n2 = notify.notifyNewMaterialRequest(fresh);
  res.redirect(
    `/klient/zlecenia/${listing.id}?ok=` +
      encodeURIComponent(
        `Zlecenie jest już wystawione i widoczne dla wykonawców. Powiadomienie dostało ${n1} z okolicy i ${n2} hurtowni.`
      )
  );
});

// ---------- Wycofanie i przywrocenie wlasnego zlecenia ----------
// Odpowiednik wycofania wyceny po stronie klienta: robota odpadla, zrobil sam,
// zalatwil poza platforma. Lepiej zdjac zlecenie, niz zostawic wykonawcow
// w przekonaniu, ze jest o co walczyc.
router.post('/zlecenia/:id/wycofaj', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;

  if (listing.status === 'work_closed' || listing.status === 'closed') {
    return res.redirect(
      `/klient/zlecenia/${listing.id}?err=` +
        encodeURIComponent('Wykonawca jest już wybrany — tego nie cofniemy jednym kliknięciem. Dogadajcie się bezpośrednio.')
    );
  }
  if (listing.status === 'cancelled') return res.redirect(`/klient/zlecenia/${listing.id}`);

  const why = (req.body.reason || '').trim().slice(0, 500) || null;
  db.prepare("UPDATE listings SET status='cancelled', material_status='none' WHERE id = ?").run(listing.id);

  // Kazdy, kto sie napracowal nad wycena, dowiaduje sie od razu.
  const waiting = db
    .prepare("SELECT DISTINCT offerer_id FROM offers WHERE listing_id = ? AND status = 'pending'")
    .all(listing.id);
  for (const w of waiting) {
    notify.notify(
      w.offerer_id, 'listing_cancelled', 'Klient wycofał zlecenie',
      `${listing.title}${why ? ` — ${why}` : ''}`, '/'
    );
  }

  res.redirect(
    `/klient/zlecenia/${listing.id}?ok=` +
      encodeURIComponent(
        waiting.length
          ? `Zlecenie wycofane. Powiadomiliśmy ${waiting.length === 1 ? 'wykonawcę, który czekał' : 'wykonawców, którzy czekali'} na decyzję.`
          : 'Zlecenie wycofane. Nikt już go nie zobaczy na tablicy.'
      )
  );
});

router.post('/zlecenia/:id/przywroc', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;
  if (listing.status !== 'cancelled') return res.redirect(`/klient/zlecenia/${listing.id}`);

  // Zlecenie, ktore nigdy nie bylo opublikowane, wraca jako szkic.
  const back = listing.published_at ? 'open' : 'draft';
  db.prepare(
    `UPDATE listings SET status = ?, material_status = CASE WHEN wants_materials=1 AND ? = 'open' THEN 'open' ELSE 'none' END
      WHERE id = ?`
  ).run(back, back, listing.id);

  res.redirect(
    `/klient/zlecenia/${listing.id}?ok=` +
      encodeURIComponent(back === 'open' ? 'Zlecenie znowu jest widoczne dla wykonawców.' : 'Zlecenie wróciło do szkiców.')
  );
});

// Zapytanie materiałowe może wystartować niezależnie od zlecenia prac (pkt 4)
router.post('/zlecenia/:id/materialy', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;
  const on = req.body.state === 'on';
  db.prepare('UPDATE listings SET wants_materials = ?, material_status = ?, materials_list = COALESCE(?, materials_list) WHERE id = ?')
    .run(on ? 1 : 0, on ? 'open' : 'none', clip(req.body.materials_list, LIMITS.materials_list), listing.id);
  let n = 0;
  if (on) n = notify.notifyNewMaterialRequest(repo.getListing(listing.id));
  res.redirect(
    `/klient/zlecenia/${listing.id}?ok=` +
      encodeURIComponent(
        on
          ? `Zapytanie materiałowe jest widoczne dla hurtowni. Powiadomienie dostało ${n} z obszaru dostaw.`
          : 'Zapytanie materiałowe zamknięte.'
      )
  );
});

// ---------- Porównanie ofert (pkt 9) ----------
router.get('/zlecenia/:id/porownanie', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;
  const kind = req.query.rodzaj === 'material' ? 'material' : 'work';

  const offers = repo.offersForListing(listing.id, kind)
    .map((o) => access.presentOffer(req.user, o))
    .map((o) => ({
      ...o,
      variants: repo.offerVariants(o.id),
      items: repo.offerItems(o.id),
      rating: repo.ratingFor(o.offerer_id),
      photos: db.prepare('SELECT * FROM photos WHERE offer_id = ? AND is_hidden = 0').all(o.id),
    }));

  res.render('client/compare', {
    title: 'Porównanie ofert',
    listing: repo.listingWithDetails(listing.id),
    offers, kind, rejectReasons: REJECT_REASONS,
  });
});

// ---------- Oferta: szczegóły z rozpiską ----------
router.get('/oferty/:id', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka oferta nie istnieje.' });
  if (!access.canViewOffer(req.user, offer)) {
    return res.status(403).render('error', {
      title: 'Brak dostępu', code: 403,
      message: 'Ta oferta została skierowana do innego konta. Oferty widzi wyłącznie ich autor i klient, do którego trafiły.',
    });
  }
  const listing = repo.listingWithDetails(offer.listing_id);
  const presented = access.presentOffer(req.user, offer);

  res.render('offer-detail', {
    title: `Oferta ${offer.number}`,
    offer: presented,
    listing,
    variants: repo.offerVariants(offer.id),
    items: repo.offerItems(offer.id),
    photos: db.prepare('SELECT * FROM photos WHERE offer_id = ? AND is_hidden = 0').all(offer.id),
    rating: repo.ratingFor(offer.offerer_id),
    versions: db.prepare('SELECT * FROM offers WHERE parent_offer_id = ? OR id = ? ORDER BY version').all(offer.id, offer.parent_offer_id || offer.id),
    canReview: access.canReview(req.user, offer),
    review: db.prepare('SELECT * FROM reviews WHERE offer_id = ?').get(offer.id) || null,
    rejectReasons: REJECT_REASONS,
    viewerIsClient: true,
  });
});

// ---------- Akceptacja oferty: ujawnienie kontaktu (pkt 9) ----------
router.post('/oferty/:id/akceptuj', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka oferta nie istnieje.' });
  const listing = repo.getListing(offer.listing_id);
  if (!access.ownsListing(req.user, listing)) {
    return res.status(403).render('error', { title: 'Brak dostępu', code: 403, message: 'Nie możesz decydować o cudzych ofertach.' });
  }
  if (offer.status !== 'pending') {
    return res.redirect(`/klient/zlecenia/${listing.id}?err=` + encodeURIComponent('Ta oferta nie jest już aktywna.'));
  }

  db.transaction(() => {
    db.prepare("UPDATE offers SET status='accepted', decided_at=datetime('now') WHERE id = ?").run(offer.id);
    // Wybór wykonawcy i wybór hurtowni mają niezależne statusy (pkt 9)
    if (offer.offer_kind === 'work') db.prepare("UPDATE listings SET status='work_closed' WHERE id = ?").run(listing.id);
    else db.prepare("UPDATE listings SET material_status='closed' WHERE id = ?").run(listing.id);
  })();

  notify.notify(
    offer.offerer_id, 'offer_accepted', 'Twoja oferta została wybrana',
    `Zlecenie: ${listing.title}. Oferta ${offer.number}. Dane kontaktowe klienta są już widoczne.`,
    `/${offer.offer_kind === 'work' ? 'wykonawca' : 'hurtownia'}/oferty/${offer.id}`
  );

  res.redirect(`/klient/oferty/${offer.id}?ok=` + encodeURIComponent('Oferta zaakceptowana. Dane kontaktowe są już widoczne.'));
});

// ---------- Odrzucenie z powodem (pkt 9) ----------
router.post('/oferty/:id/odrzuc', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka oferta nie istnieje.' });
  const listing = repo.getListing(offer.listing_id);
  if (!access.ownsListing(req.user, listing)) {
    return res.status(403).render('error', { title: 'Brak dostępu', code: 403, message: 'Nie możesz decydować o cudzych ofertach.' });
  }
  const reason = clip(req.body.reason, LIMITS.reason) || 'Bez podania powodu';
  if (offer.status === 'pending') {
    db.prepare("UPDATE offers SET status='rejected', reject_reason=?, decided_at=datetime('now') WHERE id = ?").run(reason, offer.id);
    notify.notify(
      offer.offerer_id, 'offer_rejected', 'Oferta nie została wybrana',
      `Zlecenie: ${listing.title}. Oferta ${offer.number}. Powód: ${reason}`,
      `/${offer.offer_kind === 'work' ? 'wykonawca' : 'hurtownia'}/oferty/${offer.id}`
    );
  }
  res.redirect(`/klient/zlecenia/${listing.id}?ok=` + encodeURIComponent('Oferta odrzucona, oferent dostał decyzję i powód.'));
});

// Odrzucenie kilku ofert jednym działaniem (pkt 9)
router.post('/zlecenia/:id/odrzuc-pozostale', (req, res) => {
  const listing = ownListingOr403(req, res);
  if (!listing) return;
  const reason = clip(req.body.reason, LIMITS.reason) || 'Wybrałem inną ofertę';
  const kind = req.body.kind === 'material' ? 'material' : 'work';

  const pending = db
    .prepare("SELECT * FROM offers WHERE listing_id = ? AND offer_kind = ? AND status = 'pending'")
    .all(listing.id, kind);

  db.transaction(() => {
    for (const o of pending) {
      db.prepare("UPDATE offers SET status='rejected', reject_reason=?, decided_at=datetime('now') WHERE id = ?").run(reason, o.id);
    }
  })();

  for (const o of pending) {
    notify.notify(
      o.offerer_id, 'offer_rejected', 'Oferta nie została wybrana',
      `Zlecenie: ${listing.title}. Oferta ${o.number}. Powód: ${reason}`,
      `/${kind === 'work' ? 'wykonawca' : 'hurtownia'}/oferty/${o.id}`
    );
  }
  res.redirect(`/klient/zlecenia/${listing.id}?ok=` + encodeURIComponent(`Odrzucono ofert: ${pending.length}. Każdy oferent dostał decyzję i powód.`));
});

// ---------- Zaproszenie do wyceny (pkt 6) ----------
router.post('/zaproszenia', (req, res) => {
  const contractor = db.prepare("SELECT * FROM users WHERE id = ? AND role = 'contractor' AND is_blocked = 0").get(req.body.contractor_id);
  const listing = repo.getListing(req.body.listing_id);
  if (!contractor || !listing || !access.ownsListing(req.user, listing)) {
    return res.status(403).render('error', { title: 'Brak dostępu', code: 403, message: 'Nie można wysłać zaproszenia do tego zlecenia.' });
  }
  const exists = db.prepare('SELECT 1 FROM invitations WHERE listing_id = ? AND contractor_id = ?').get(listing.id, contractor.id);
  if (!exists) {
    db.prepare('INSERT INTO invitations (listing_id, client_id, contractor_id, message) VALUES (?, ?, ?, ?)')
      .run(listing.id, req.user.id, contractor.id, clip(req.body.message, LIMITS.note));
    notify.notify(
      contractor.id, 'invitation', 'Zaproszenie do wyceny',
      `${listing.title} — ${listing.city}`, `/wykonawca/zlecenia/${listing.id}`
    );
  }
  const back = req.body.back || `/wykonawcy/${contractor.id}`;
  res.redirect(back + '?ok=' + encodeURIComponent(exists ? 'Ten wykonawca był już zaproszony do tego zlecenia.' : 'Zaproszenie wysłane.'));
});

// ---------- Opinia po zaakceptowanej ofercie (pkt 10) ----------
router.post('/oferty/:id/opinia', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ?').get(req.params.id);
  if (!offer) return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: 'Taka oferta nie istnieje.' });
  if (!access.canReview(req.user, offer)) {
    return res.status(403).render('error', {
      title: 'Brak dostępu', code: 403,
      message: 'Opinię można dodać tylko do własnej zaakceptowanej oferty i tylko raz.',
    });
  }
  const rating = Math.max(1, Math.min(5, parseInt(req.body.rating, 10) || 0));
  db.prepare(
    'INSERT INTO reviews (offer_id, listing_id, author_id, target_id, rating, comment) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(offer.id, offer.listing_id, req.user.id, offer.offerer_id, rating, clip(req.body.comment, LIMITS.description));

  notify.notify(offer.offerer_id, 'review', 'Nowa opinia', `Klient wystawił ocenę ${rating}/5 do oferty ${offer.number}.`, '/powiadomienia');
  res.redirect(`/klient/oferty/${offer.id}?ok=` + encodeURIComponent('Dziękujemy za opinię.'));
});

// ---------- Historia zaakceptowanych wycen (pkt 9) ----------
router.get('/historia', (req, res) => {
  const rows = db
    .prepare(
      `SELECT o.*, l.title AS listing_title, l.city
       FROM offers o JOIN listings l ON l.id = o.listing_id
       WHERE l.client_id = ? AND o.status IN ('accepted','rejected','superseded')
       ORDER BY o.decided_at DESC, o.id DESC`
    )
    .all(req.user.id)
    .map((o) => access.presentOffer(req.user, o));
  res.render('client/history', { title: 'Historia wycen', rows });
});

module.exports = router;
