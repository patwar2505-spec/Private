'use strict';
const express = require('express');
const db = require('../lib/db');
const { requireRole } = require('../lib/auth');
const { upload } = require('../lib/upload');
const access = require('../lib/access');
const notify = require('../lib/notify');
const repo = require('../lib/repo');
const { clip, LIMITS } = require('../lib/text');
const { parseItems } = require('../lib/items');
const templates = require('../lib/templates');
const { withdrawOffer } = require('../lib/offer-actions');
const { formatArea } = require('../lib/geo');
const { paginate, pageUrl } = require('../lib/paging');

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
  // Trzeci widok obok "dopasowane" i "wszystkie": to, co wykonawca sam schowal.
  const onlyHidden = req.query.widok === 'ukryte';
  const scope = req.query.widok === 'wszystkie' || onlyHidden ? 'all' : 'matched';

  const listings = repo.listingsForProvider(req.user, {
    kind: 'work',
    scope,
    hidden: onlyHidden ? 'only' : 'exclude',
    categoryId: req.query.kategoria || null,
    city: req.query.miasto || null,
    maxKm: req.query.promien || null,
    q: req.query.szukaj || null,
    onlyNew: req.query.nowe === '1',
  });

  // Dwadziescia ogloszen na strone: cala lista to przy pieciuset zleceniach
  // kilkaset kilobajtow HTML-a, czego nikt na telefonie nie przewinie.
  const pager = paginate(listings, req.query.strona);

  res.render('contractor/dashboard', {
    title: onlyHidden ? 'Ukryte zlecenia' : scope === 'all' ? 'Wszystkie zlecenia' : 'Zlecenia dopasowane do mnie',
    onlyHidden,
    profile,
    area: profile ? formatArea(profile.city, profile.radius_km) : null,
    listings: pager.rows,
    pager,
    pageHref: (n) => pageUrl('/wykonawca', req.query, n),
    scope,
    filters: {
      kategoria: req.query.kategoria || '',
      miasto: req.query.miasto || '',
      promien: req.query.promien || '',
      szukaj: req.query.szukaj || '',
      nowe: req.query.nowe === '1',
    },
    matchedCount: repo.matchedCount(req.user, 'work'),
    hiddenCount: repo.hiddenCount(req.user, 'work'),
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
    hiddenByMe: !!db.prepare('SELECT 1 FROM hidden_listings WHERE user_id = ? AND listing_id = ?').get(req.user.id, listing.id),
    invitation: db.prepare('SELECT * FROM invitations WHERE listing_id = ? AND contractor_id = ?').get(listing.id, req.user.id) || null,
    competitorCount: db.prepare("SELECT COUNT(*) c FROM offers WHERE listing_id = ? AND offer_kind='work' AND status='pending'").get(listing.id).c,
  });
});

// ---------- "Tego nie chce": osobiste ukrycie zlecenia ----------
// Wykonawca przeglada tablice codziennie i co drugie zlecenie go nie dotyczy.
// Ukrycie dziala tylko na jego widok - ogloszenie zyje dalej, klient nic nie widzi.
function backTo(req, fallback) {
  const b = req.body.back;
  return typeof b === 'string' && b.startsWith('/wykonawca') ? b : fallback;
}

router.post('/zlecenia/:id/ukryj', (req, res) => {
  const listing = visibleListingOr403(req, res);
  if (!listing) return;
  db.prepare('INSERT OR IGNORE INTO hidden_listings (user_id, listing_id) VALUES (?, ?)').run(req.user.id, listing.id);

  const back = backTo(req, '/wykonawca');
  res.redirect(
    back + (back.includes('?') ? '&' : '?') + 'tip=' +
      encodeURIComponent(`Zlecenie #${listing.id} schowane. Znajdziesz je pod „Ukryte przeze mnie” i możesz przywrócić.`)
  );
});

router.post('/zlecenia/:id/odkryj', (req, res) => {
  db.prepare('DELETE FROM hidden_listings WHERE user_id = ? AND listing_id = ?').run(req.user.id, req.params.id);
  const back = backTo(req, '/wykonawca?widok=ukryte');
  res.redirect(back + (back.includes('?') ? '&' : '?') + 'ok=' + encodeURIComponent('Zlecenie wróciło na listę.'));
});

// ---------- Formularz wyceny (pkt 7) ----------
router.get('/zlecenia/:id/wycena', (req, res) => {
  const listing = visibleListingOr403(req, res);
  if (!listing) return;
  // Wycofanego zlecenia nie wycenia sie na nowo. Podglad zostaje dla tych,
  // ktorzy zdazyli zlozyc oferte - ale praca juz nie istnieje.
  if (listing.status === 'cancelled') {
    return res.redirect(
      `/wykonawca/zlecenia/${listing.id}?err=` + encodeURIComponent('Klient wycofał to zlecenie — nie da się go już wycenić.')
    );
  }
  const existing = db.prepare('SELECT * FROM offers WHERE listing_id = ? AND offerer_id = ? AND status IN (\'pending\',\'accepted\')').get(listing.id, req.user.id);
  if (existing && req.query.aktualizacja !== '1') {
    return res.redirect(`/wykonawca/oferty/${existing.id}?ok=` + encodeURIComponent('Masz już wycenę do tego zlecenia. Możesz wystawić zaktualizowaną wersję.'));
  }

  // Szablon tylko wypelnia formularz wartosciami startowymi. Po wstawieniu
  // kazde pole zostaje zwyklym polem do zmiany, a wysylka niczego nie sprawdza.
  const chosen = req.query.szablon ? templates.get(req.query.szablon, req.user.id) : null;
  if (chosen) templates.markUsed(chosen.id);

  res.render('contractor/offer-form', {
    title: 'Nowa wycena',
    listing: repo.listingWithDetails(listing.id),
    variantLabels: VARIANT_LABELS,
    gallery: db.prepare('SELECT * FROM photos WHERE gallery_user = ? AND is_hidden = 0 ORDER BY id DESC').all(req.user.id),
    parentOffer: req.query.aktualizacja === '1' && existing ? existing : null,
    myTemplates: templates.listFor(req.user.id, listing.category_id),
    prefill: chosen,
  });
});

// ---------- Szablony wycen: zapis, lista, usuniecie ----------
router.post('/oferty/:id/szablon', (req, res) => {
  const offer = db.prepare('SELECT * FROM offers WHERE id = ? AND offerer_id = ?').get(req.params.id, req.user.id);
  if (!offer) {
    return res.status(403).render('error', {
      title: 'Brak dostępu', code: 403, message: 'Jako szablon można zapisać wyłącznie własną wycenę.',
    });
  }
  const listing = db.prepare('SELECT * FROM listings WHERE id = ?').get(offer.listing_id);
  const fallback = `${repo.categoryPath(listing.category_id)} — ${new Date().toISOString().slice(0, 10)}`;
  const name = (req.body.name || '').trim() || fallback;
  const id = templates.saveFromOffer(offer, name);
  res.redirect(
    `/wykonawca/szablony?ok=` +
      encodeURIComponent(`Zapisano szablon „${name}”. Wstawisz go przy kolejnej wycenie jednym kliknięciem.`) +
      `#szablon-${id}`
  );
});

router.get('/szablony', (req, res) => {
  res.render('contractor/templates', {
    title: 'Moje szablony wycen',
    myTemplates: templates.listFor(req.user.id),
  });
});

router.post('/szablony/:id/usun', (req, res) => {
  templates.remove(req.params.id, req.user.id);
  res.redirect('/wykonawca/szablony?ok=' + encodeURIComponent('Szablon usunięty.'));
});

router.post('/zlecenia/:id/wycena', upload.array('offer_photos', 6), (req, res) => {
  const listing = visibleListingOr403(req, res);
  if (!listing) return;
  // Wycofanego zlecenia nie wycenia sie na nowo. Podglad zostaje dla tych,
  // ktorzy zdazyli zlozyc oferte - ale praca juz nie istnieje.
  if (listing.status === 'cancelled') {
    return res.redirect(
      `/wykonawca/zlecenia/${listing.id}?err=` + encodeURIComponent('Klient wycofał to zlecenie — nie da się go już wycenić.')
    );
  }

  // Wycena wychodzi zawsze. Brak wariantu lub brak ceny to nie błąd — wykonawca
  // bywa na etapie "przyjadę, zmierzę i wtedy podam cenę". Braki pokazujemy potem
  // jako podpowiedź, a klient widzi je na ofercie jako "cena do ustalenia".
  const picked = [].concat(req.body.variant || []).filter((v) => VARIANT_LABELS[v]);
  const variantsWanted = picked.length ? picked : ['labor_materials'];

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
        clip(req.body.term, LIMITS.term),
        clip(req.body.valid_until, LIMITS.term),
        clip(req.body.scope, LIMITS.scope),
        clip(req.body.extra_costs, LIMITS.scope),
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
        clip(req.body[`scope_${v}`], LIMITS.scope),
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

  const hints = [];
  if (!picked.length) hints.push('wariant ustawiliśmy na „robocizna + materiał wykonawcy” — możesz go zmienić w aktualizacji');
  if (!variantsWanted.some((v) => req.body[`price_min_${v}`] || req.body[`price_max_${v}`]))
    hints.push('bez ceny klient zobaczy „cena do ustalenia” i nie porówna oferty z innymi');
  if (!items.length) hints.push('rozpiska z ilościami i stawkami buduje zaufanie, ale nie jest obowiązkowa');
  if (!(req.body.term || '').trim()) hints.push('termin realizacji to częste pierwsze pytanie klienta');
  // Jednorazowa zachęta: kto rozpisał wycenę, ten nie musi pisać jej drugi raz.
  if (items.length >= 2 && !templates.listFor(req.user.id).length)
    hints.push('tę rozpiskę możesz zapisać jako szablon i wstawić ją przy kolejnej wycenie');
  // Minus przed cena to prawie na pewno literowka, a nie ryczalt. Nie blokujemy
  // wysylki - tylko mowimy, co klient zobaczy, zeby dalo sie to poprawic.
  const ceny = variantsWanted
    .flatMap((v) => [req.body[`price_min_${v}`], req.body[`price_max_${v}`]])
    .map((x) => Number(String(x || '').replace(',', '.')))
    .filter((x) => Number.isFinite(x));
  if (ceny.some((v) => v < 0)) hints.push('któraś cena wyszła ujemna — klient zobaczy ją z minusem, sprawdź, czy to nie literówka');
  if (ceny.some((v) => v > 50000000)) hints.push('cena wygląda na wpisaną z przypadkowym zerem — sprawdź rząd wielkości');
  const tip = hints.length ? '&tip=' + encodeURIComponent(hints.join('; ') + '. Wszystko działa też bez tego.') : '';

  res.redirect(
    `/wykonawca/oferty/${offerId}?ok=` +
      encodeURIComponent(parent ? 'Zaktualizowana wersja wysłana do zatwierdzenia.' : 'Wycena wysłana do klienta.') + tip
  );
});

// ---------- Wycofanie wlasnej wyceny ----------
// Status "withdrawn" byl w schemacie od poczatku, ale nie bylo jak go nadac.
router.post('/oferty/:id/wycofaj', (req, res) => {
  const r = withdrawOffer(req.user, req.params.id, req.body.reason);
  if (!r.ok && r.code === 404) {
    return res.status(404).render('error', { title: 'Nie znaleziono', code: 404, message: r.message });
  }
  const back = `/wykonawca/oferty/${req.params.id}`;
  return res.redirect(back + (r.ok ? '?ok=' : '?err=') + encodeURIComponent(r.message));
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
    saveTemplate: {
      action: `/wykonawca/oferty/${offer.id}/szablon`,
      suggestedName: `${listing.category_path} — ${listing.city || 'wzór'}`,
      alreadySaved: db
        .prepare('SELECT COUNT(*) c FROM offer_templates WHERE owner_id = ?')
        .get(req.user.id).c,
    },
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
    clip(req.body.display_name, LIMITS.name) || 'Profil',
    req.body.entity_type === 'person' ? 'person' : 'company',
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

  res.redirect('/wykonawca/profil?ok=' + encodeURIComponent('Profil i obszar działania zapisane.'));
});

router.post('/profil/galeria', upload.array('gallery', 10), (req, res) => {
  const ins = db.prepare('INSERT INTO photos (gallery_user, stored_name, original_name, mime, caption) VALUES (?, ?, ?, ?, ?)');
  for (const f of req.files || []) ins.run(req.user.id, f.filename, f.originalname, f.mimetype, clip(req.body.caption, LIMITS.note));
  res.redirect('/wykonawca/profil?ok=' + encodeURIComponent('Zdjęcia dodane do galerii realizacji.'));
});

router.post('/profil/galeria/:id/usun', (req, res) => {
  db.prepare('DELETE FROM photos WHERE id = ? AND gallery_user = ?').run(req.params.id, req.user.id);
  res.redirect('/wykonawca/profil?ok=' + encodeURIComponent('Zdjęcie usunięte.'));
});

module.exports = router;
