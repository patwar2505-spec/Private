'use strict';
const db = require('./db');
const { hashPassword } = require('./auth');
const TIPS = require('./tips-data');

// ---------- Miejscowości (promień w linii prostej, pkt 5) ----------
const CITIES = [
  ['Rybnik', 'śląskie', 50.0922, 18.5419],
  ['Żory', 'śląskie', 50.0455, 18.7005],
  ['Jastrzębie-Zdrój', 'śląskie', 49.9506, 18.5705],
  ['Racibórz', 'śląskie', 50.0917, 18.2194],
  ['Wodzisław Śląski', 'śląskie', 50.0023, 18.4575],
  ['Gliwice', 'śląskie', 50.2945, 18.6714],
  ['Zabrze', 'śląskie', 50.3249, 18.7857],
  ['Katowice', 'śląskie', 50.2599, 19.0216],
  ['Tychy', 'śląskie', 50.1372, 18.9661],
  ['Sosnowiec', 'śląskie', 50.2863, 19.1041],
  ['Bielsko-Biała', 'śląskie', 49.8224, 19.0584],
  ['Częstochowa', 'śląskie', 50.7971, 19.1203],
  ['Opole', 'opolskie', 50.6751, 17.9213],
  ['Kraków', 'małopolskie', 50.0647, 19.9450],
  ['Nowy Sącz', 'małopolskie', 49.6174, 20.7154],
  ['Wrocław', 'dolnośląskie', 51.1079, 17.0385],
  ['Łódź', 'łódzkie', 51.7592, 19.4560],
  ['Kielce', 'świętokrzyskie', 50.8661, 20.6286],
  ['Poznań', 'wielkopolskie', 52.4064, 16.9252],
  ['Warszawa', 'mazowieckie', 52.2297, 21.0122],
  ['Lublin', 'lubelskie', 51.2465, 22.5684],
  ['Rzeszów', 'podkarpackie', 50.0412, 21.9991],
  ['Gdańsk', 'pomorskie', 54.3520, 18.6466],
  ['Szczecin', 'zachodniopomorskie', 53.4285, 14.5528],
  ['Bydgoszcz', 'kujawsko-pomorskie', 53.1235, 18.0084],
  ['Toruń', 'kujawsko-pomorskie', 53.0138, 18.5984],
  ['Olsztyn', 'warmińsko-mazurskie', 53.7784, 20.4801],
  ['Białystok', 'podlaskie', 53.1325, 23.1688],
  ['Zielona Góra', 'lubuskie', 51.9356, 15.5062],
];

// ---------- Kategorie prac (pkt 3) ----------
// Pełne drzewo branży (13 działów prac, 130 podkategorii) oraz pola formularza
// trzymamy w osobnym pliku, żeby dało się je czytać i rozbudowywać bez grzebania w zasiewie.
const { WORK_TREE, MATERIAL_TREE, DEFAULT_FIELDS, KEYWORDS } = require('./catalog');

function seed() {
  const insertCity = db.prepare('INSERT INTO cities (name, voivodeship, lat, lon) VALUES (?, ?, ?, ?)');
  if (db.prepare('SELECT COUNT(*) c FROM cities').get().c === 0) {
    const tx = db.transaction(() => CITIES.forEach((c) => insertCity.run(...c)));
    tx();
  }

  const insCat = db.prepare(
    'INSERT OR IGNORE INTO categories (parent_id, kind, name, slug, sort) VALUES (?, ?, ?, ?, ?)'
  );
  const getCat = db.prepare('SELECT * FROM categories WHERE slug = ?');

  function seedTree(tree, kind) {
    tree.forEach(([name, slug, children], i) => {
      insCat.run(null, kind, name, slug, i);
      const parent = getCat.get(slug);
      (children || []).forEach(([cn, cs], j) => insCat.run(parent.id, kind, cn, cs, j));
    });
  }

  // Pola formularza bierzemy z drzewa: kazda podkategoria moze miec wlasny zestaw,
  // a bez niego dostaje dwa pola ogolne. Zadne pole nie blokuje wystawienia zlecenia.
  const FIELDS = {};
  WORK_TREE.forEach(([, , children]) => {
    (children || []).forEach(([, slug, spec]) => {
      if (spec && spec.length) FIELDS[slug] = spec;
    });
  });
  seedTree(WORK_TREE, 'work');
  seedTree(MATERIAL_TREE, 'material');

  // Slowa, ktorymi klient szuka naprawde ("prad", "hydraulik", "kafelki").
  const setKw = db.prepare('UPDATE categories SET keywords = ? WHERE slug = ? AND (keywords IS NULL OR keywords = ?)');
  db.transaction(() => {
    for (const [slug, words] of Object.entries(KEYWORDS)) setKw.run(words, slug, '');
  })();

  // Pola formularza
  const insField = db.prepare(
    `INSERT INTO category_fields (category_id, label, name, type, unit, options, hint, is_required, sort)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const workCats = db.prepare("SELECT * FROM categories WHERE kind = 'work' AND parent_id IS NOT NULL").all();
  const tx2 = db.transaction(() => {
    for (const cat of workCats) {
      const has = db.prepare('SELECT COUNT(*) c FROM category_fields WHERE category_id = ?').get(cat.id).c;
      if (has > 0) continue;
      const spec = FIELDS[cat.slug] || DEFAULT_FIELDS;
      spec.forEach((f, i) => {
        const [label, name, type, unit, options, hint, req] = f;
        insField.run(cat.id, label, name, type, unit, options, hint, req ? 1 : 0, i);
      });
    }
  });
  tx2();

  // ---------- Podpowiedzi dla klienta przy wystawianiu zlecenia ----------
  const insTip = db.prepare('INSERT INTO category_tips (category_id, tip_type, text, sort) VALUES (?, ?, ?, ?)');
  const tx2b = db.transaction(() => {
    for (const [slug, tips] of Object.entries(TIPS)) {
      const cat = getCat.get(slug);
      if (!cat) continue;
      const has = db.prepare('SELECT COUNT(*) c FROM category_tips WHERE category_id = ?').get(cat.id).c;
      if (has > 0) continue;
      for (const type of ['measure', 'photo', 'question', 'warning']) {
        (tips[type] || []).forEach((text, i) => insTip.run(cat.id, type, text, i));
      }
      if (tips.template) insTip.run(cat.id, 'template', tips.template, 0);
    }
  });
  tx2b();

  // ---------- Konta demo ----------
  const city = (n) => db.prepare('SELECT * FROM cities WHERE name = ?').get(n);
  const insUser = db.prepare(
    'INSERT OR IGNORE INTO users (role, email, pass_hash, full_name, phone) VALUES (?, ?, ?, ?, ?)'
  );
  const insProfile = db.prepare(
    `INSERT OR IGNORE INTO profiles (user_id, entity_type, display_name, nip, description, city, lat, lon, radius_km)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insProfCat = db.prepare('INSERT OR IGNORE INTO profile_categories (user_id, category_id) VALUES (?, ?)');
  const userByEmail = db.prepare('SELECT * FROM users WHERE email = ?');

  const demo = [
    { role: 'admin', email: 'admin@platforma.test', name: 'Administrator platformy', phone: '320000000' },
    { role: 'client', email: 'klient@platforma.test', name: 'Anna Kowalska', phone: '601100200' },
    { role: 'client', email: 'klient2@platforma.test', name: 'Marek Nowicki', phone: '601100201' },
    {
      role: 'contractor', email: 'wykonawca@platforma.test', name: 'Tomasz Zieliński', phone: '602200300',
      profile: { entity_type: 'company', display_name: 'ZIELBUD Usługi Budowlane', nip: '6422334455',
        city: 'Rybnik', radius: 109,
        description: 'Kompleksowe ocieplenia, elewacje i stan surowy. 14 lat na rynku, własne rusztowania.',
        cats: ['elewacje-i-ocieplenia', 'izolacja-ocieplenie', 'tynkowanie-elewacji', 'budowa-od-podstaw', 'murowanie'] },
    },
    {
      role: 'contractor', email: 'dekarz@platforma.test', name: 'Piotr Mazur', phone: '602200301',
      profile: { entity_type: 'company', display_name: 'DACH-MAZUR', nip: '6422334466',
        city: 'Żory', radius: 60,
        description: 'Dachy od więźby po obróbki. Montaż okien dachowych i rynien.',
        cats: ['dachy', 'pokrycie-dachu', 'wiezba-dachowa', 'rynny'] },
    },
    {
      role: 'contractor', email: 'zlotarak@platforma.test', name: 'Jacek Wrona', phone: '602200302',
      profile: { entity_type: 'person', display_name: 'Jacek — złota rączka', nip: null,
        city: 'Rybnik', radius: 25,
        description: 'Montaż mebli, drobne naprawy, poprawki malarskie. Pracuję po godzinach i w weekendy.',
        cats: ['drobne-prace', 'montaz-mebli', 'drobne-naprawy', 'poprawki-malarskie'] },
    },
    {
      role: 'wholesaler', email: 'hurtownia@platforma.test', name: 'Biuro handlowe BUDMAX', phone: '324400500',
      profile: { entity_type: 'company', display_name: 'BUDMAX Hurtownia Budowlana', nip: '6422555666',
        city: 'Rybnik', radius: 80,
        description: 'Materiały budowlane i izolacje. Dostawa HDS, transport własny.',
        cats: ['mat-izolacje', 'mat-murowe', 'mat-wykonczenie'] },
    },
    {
      role: 'wholesaler', email: 'hurtownia2@platforma.test', name: 'Dział sprzedaży DOMBUD', phone: '324400501',
      profile: { entity_type: 'company', display_name: 'DOMBUD Centrum Materiałów', nip: '6422555677',
        city: 'Gliwice', radius: 70,
        description: 'Pokrycia dachowe, kostka brukowa, ogrodzenia. Rabaty dla stałych klientów.',
        cats: ['mat-dachowe', 'mat-kostka-ogrodzenia', 'mat-murowe'] },
    },
  ];

  const pass = hashPassword('demo1234');
  const tx3 = db.transaction(() => {
    for (const d of demo) {
      insUser.run(d.role, d.email, pass, d.name, d.phone);
      const u = userByEmail.get(d.email);
      if (d.profile) {
        const c = city(d.profile.city);
        insProfile.run(u.id, d.profile.entity_type, d.profile.display_name, d.profile.nip,
          d.profile.description, d.profile.city, c.lat, c.lon, d.profile.radius);
        for (const slug of d.profile.cats) {
          const cat = getCat.get(slug);
          if (cat) insProfCat.run(u.id, cat.id);
        }
      }
    }
  });
  tx3();

  console.log('Seed gotowy:');
  console.log('  miejscowości:', db.prepare('SELECT COUNT(*) c FROM cities').get().c);
  console.log('  kategorie:   ', db.prepare('SELECT COUNT(*) c FROM categories').get().c);
  console.log('  pola formularzy:', db.prepare('SELECT COUNT(*) c FROM category_fields').get().c);
  console.log('  podpowiedzi:  ', db.prepare('SELECT COUNT(*) c FROM category_tips').get().c);
  console.log('  konta:       ', db.prepare('SELECT COUNT(*) c FROM users').get().c);
}

if (require.main === module) seed();
module.exports = seed;
