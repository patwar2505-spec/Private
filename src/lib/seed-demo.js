'use strict';
/**
 * Scenariusz pokazowy: zlecenie z dwiema żywymi wycenami prac i jedną wyceną materiałów.
 * Dzięki temu po `npm run demo` od razu widać porównanie ofert bez ręcznego klikania.
 * Uruchomienie: npm run demo
 */
const db = require('./db');
const repo = require('./repo');
const notify = require('./notify');

function userBy(email) {
  return db.prepare('SELECT * FROM users WHERE email = ?').get(email);
}

function run() {
  const klient = userBy('klient@platforma.test');
  const zielbud = userBy('wykonawca@platforma.test');
  const zlota = userBy('zlotarak@platforma.test');
  const budmax = userBy('hurtownia@platforma.test');
  if (!klient || !zielbud || !zlota || !budmax) {
    console.error('Brak kont demonstracyjnych — uruchom najpierw: npm run seed');
    process.exit(1);
  }

  const category = db.prepare("SELECT * FROM categories WHERE slug = 'izolacja-ocieplenie'").get();
  const city = db.prepare("SELECT * FROM cities WHERE name = 'Rybnik'").get();

  const existing = db
    .prepare("SELECT * FROM listings WHERE client_id = ? AND title LIKE 'Ocieplenie domu — pokaz%'")
    .get(klient.id);
  if (existing) {
    console.log('Scenariusz pokazowy już istnieje: zlecenie #' + existing.id);
    return existing.id;
  }

  const listingId = db.transaction(() => {
    const info = db
      .prepare(
        `INSERT INTO listings
           (client_id, category_id, title, description, city, lat, lon, address_private,
            preferred_term, needs_measurement, wants_materials, materials_list, status, material_status, published_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, 'open', 'open', datetime('now'))`
      )
      .run(
        klient.id, category.id,
        'Ocieplenie domu — pokaz porównania ofert',
        'Dom parterowy z poddaszem użytkowym, ściany z pustaka ceramicznego, nieocieplone.\n' +
          'Powierzchnia ścian ok. 180 m², otwory ok. 20 m². Planuję styropian grafitowy 15 cm i tynk silikonowy.\n' +
          'Dookoła budynku jest miejsce na rusztowanie. Termin: wiosna.',
        city.name, city.lat, city.lon, 'ul. Pokazowa 7',
        'kwiecień–maj',
        'styropian grafitowy 15 cm, klej, siatka, tynk silikonowy'
      );
    const id = info.lastInsertRowid;

    const fields = repo.fieldsFor(category.id);
    const answer = (name, value) => {
      const f = fields.find((x) => x.name === name);
      if (f) db.prepare('INSERT INTO listing_answers (listing_id, field_id, value) VALUES (?, ?, ?)').run(id, f.id, value);
    };
    answer('powierzchnia_scian', '180');
    answer('powierzchnia_otworow', '20');
    answer('kondygnacje', '2');
    answer('grubosc', '15');
    answer('rodzaj_izolacji', 'Styropian grafitowy');
    return id;
  })();

  // ---- Oferta 1: firma, oba warianty, pełna rozpiska ----
  const offer1 = db.transaction(() => {
    const number = repo.nextOfferNumber('work');
    const info = db
      .prepare(
        `INSERT INTO offers (number, listing_id, offerer_id, offer_kind, estimate_type, term, valid_until, scope, extra_costs, status)
         VALUES (?, ?, ?, 'work', 'orientacyjna', ?, ?, ?, ?, 'pending')`
      )
      .run(
        number, listingId, zielbud.id,
        '3 tygodnie od akceptacji', '30 dni',
        'Przygotowanie i gruntowanie podłoża, klejenie i kołkowanie izolacji, siatka, podkład, tynk silikonowy. Uprzątnięcie terenu.',
        'Rusztowanie 1 200 zł, wywóz odpadów 300 zł'
      );
    const id = info.lastInsertRowid;
    const v = db.prepare('INSERT INTO offer_variants (offer_id, variant, price_min, price_max, is_range, scope, sort) VALUES (?, ?, ?, ?, ?, ?, ?)');
    v.run(id, 'labor_materials', 32000, null, 0, 'Komplet z moimi materiałami.', 0);
    v.run(id, 'labor_only', 14400, null, 0, 'Sama robocizna, materiały kupuje klient.', 1);

    const it = db.prepare(
      `INSERT INTO offer_items (offer_id, item_group, name, params, qty, unit, waste_pct, qty_to_buy, unit_price, total, assumptions, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    it.run(id, 'labor', 'Ocieplenie ścian — robocizna', 'metoda lekka mokra', 160, 'm²', null, null, 90, 14400, '180 m² ścian minus 20 m² otworów', 0);
    it.run(id, 'material', 'Styropian grafitowy EPS 70', 'grubość 15 cm', 160, 'm²', 5, 168, 48, 7680, 'zapas 5% na docinki', 1);
    it.run(id, 'material', 'Klej do styropianu', 'worek 25 kg, 5 kg/m²', 34, 'szt.', null, null, 38, 1292, 'przyjęte 5 kg kleju na m²', 2);
    it.run(id, 'material', 'Siatka z włókna szklanego', '145 g/m²', 180, 'm²', 10, 198, 4.5, 810, 'zakłady siatki 10%', 3);
    it.run(id, 'extra', 'Rusztowanie', 'montaż, wynajem 3 tygodnie, demontaż', 1, 'kpl.', null, null, 1200, 1200, 'własne rusztowanie', 4);
    return id;
  })();

  // ---- Oferta 2: osoba prywatna, sama robocizna, tańsza ----
  const offer2 = db.transaction(() => {
    const number = repo.nextOfferNumber('work');
    const info = db
      .prepare(
        `INSERT INTO offers (number, listing_id, offerer_id, offer_kind, estimate_type, term, valid_until, scope, extra_costs, status)
         VALUES (?, ?, ?, 'work', 'orientacyjna', ?, ?, ?, ?, 'pending')`
      )
      .run(
        number, listingId, zlota.id,
        '2 tygodnie, start od połowy kwietnia', '14 dni',
        'Klejenie i kołkowanie, siatka, tynk. Bez przygotowania podłoża — ściany muszą być równe.',
        'Rusztowanie po stronie klienta'
      );
    const id = info.lastInsertRowid;
    db.prepare('INSERT INTO offer_variants (offer_id, variant, price_min, price_max, is_range, scope, sort) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, 'labor_only', 12800, 15000, 1, 'Sama robocizna, widełki zależne od stanu ścian.', 0);
    db.prepare(
      `INSERT INTO offer_items (offer_id, item_group, name, params, qty, unit, unit_price, total, assumptions, tbd_after_measurement, sort)
       VALUES (?, 'labor', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, 'Ocieplenie ścian — robocizna', 'bez przygotowania podłoża', 160, 'm²', 80, 12800, 'cena końcowa po obejrzeniu ścian', 1, 0);
    return id;
  })();

  // ---- Wycena materiałów od hurtowni ----
  const offer3 = db.transaction(() => {
    const number = repo.nextOfferNumber('material');
    const info = db
      .prepare(
        `INSERT INTO offers (number, listing_id, offerer_id, offer_kind, estimate_type, term, valid_until, scope,
           delivery_cost, delivery_term, availability, status)
         VALUES (?, ?, ?, 'material', 'orientacyjna', ?, ?, ?, ?, ?, ?, 'pending')`
      )
      .run(
        number, listingId, budmax.id, null, '14 dni',
        'Materiały z dostawą pod wskazany adres, rozładunek po stronie klienta.',
        350, '3 dni robocze', 'Komplet poza siatką dostępny z magazynu'
      );
    const id = info.lastInsertRowid;
    db.prepare('INSERT INTO offer_variants (offer_id, variant, price_min, is_range, scope) VALUES (?, ?, ?, 0, ?)')
      .run(id, 'material_supply', 9800, 'Materiały z dostawą');
    const it = db.prepare(
      `INSERT INTO offer_items (offer_id, item_group, name, params, qty, unit, unit_price, total, availability, substitute, sort)
       VALUES (?, 'material', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    it.run(id, 'Styropian grafitowy EPS 70', 'grubość 15 cm, paczka 2,5 m²', 168, 'm²', 46, 7728, 'z magazynu', 'EPS 80 w tej samej cenie', 0);
    it.run(id, 'Klej do styropianu', 'worek 25 kg', 34, 'szt.', 38, 1292, 'z magazynu', null, 1);
    it.run(id, 'Siatka z włókna szklanego', 'rolka 50 m², 145 g/m²', 198, 'm²', 4.2, 831.6, '3 dni robocze', 'siatka 160 g/m² +12%', 2);
    return id;
  })();

  const listing = repo.getListing(listingId);
  notify.notify(klient.id, 'new_offer', 'Nowa wycena do Twojego zlecenia', `${listing.title} — dwie wyceny prac i wycena materiałów`, `/klient/zlecenia/${listingId}`);
  notify.notifyNewListing(listing);
  notify.notifyNewMaterialRequest(listing);

  console.log('Scenariusz pokazowy gotowy:');
  console.log('  zlecenie #' + listingId + ' — ' + listing.title);
  console.log('  wyceny prac: #' + offer1 + ', #' + offer2 + ' (obie oczekują na decyzję)');
  console.log('  wycena materiałów: #' + offer3);
  console.log('  zaloguj się jako klient@platforma.test / demo1234 i otwórz porównanie ofert');
  return listingId;
}

if (require.main === module) run();
module.exports = run;
