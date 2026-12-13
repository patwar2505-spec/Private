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
const WORK_TREE = [
  ['Budowa od podstaw', 'budowa-od-podstaw', [
    ['Roboty ziemne', 'roboty-ziemne'],
    ['Fundamenty', 'fundamenty'],
    ['Murowanie', 'murowanie'],
    ['Stropy', 'stropy'],
    ['Stan surowy', 'stan-surowy'],
  ]],
  ['Dachy', 'dachy', [
    ['Więźba dachowa', 'wiezba-dachowa'],
    ['Pokrycie dachu', 'pokrycie-dachu'],
    ['Obróbki blacharskie', 'obrobki-blacharskie'],
    ['Rynny', 'rynny'],
    ['Remont dachu', 'remont-dachu'],
  ]],
  ['Elewacje i ocieplenia', 'elewacje-i-ocieplenia', [
    ['Izolacja i ocieplenie', 'izolacja-ocieplenie'],
    ['Tynkowanie elewacji', 'tynkowanie-elewacji'],
    ['Malowanie elewacji', 'malowanie-elewacji'],
    ['Renowacja elewacji', 'renowacja-elewacji'],
  ]],
  ['Remonty i wykończenia', 'remonty-i-wykonczenia', [
    ['Gładzie', 'gladzie'],
    ['Malowanie wnętrz', 'malowanie-wnetrz'],
    ['Płytki', 'plytki'],
    ['Podłogi', 'podlogi'],
    ['Zabudowa g-k', 'zabudowa-gk'],
    ['Łazienki', 'lazienki'],
    ['Wykończenie pod klucz', 'wykonczenie-pod-klucz'],
  ]],
  ['Instalacje i przyłącza', 'instalacje-i-przylacza', [
    ['Wod-kan', 'wod-kan'],
    ['Elektryka', 'elektryka'],
    ['Ogrzewanie i CO', 'ogrzewanie-co'],
    ['Gaz', 'gaz'],
    ['Wentylacja', 'wentylacja'],
    ['Rekuperacja', 'rekuperacja'],
    ['Klimatyzacja', 'klimatyzacja'],
    ['Instalacje teletechniczne', 'teletechnika'],
  ]],
  ['Prace wokół domu', 'prace-wokol-domu', [
    ['Bruk i kostka', 'bruk-kostka'],
    ['Podjazdy', 'podjazdy'],
    ['Tarasy', 'tarasy'],
    ['Ogrodzenia', 'ogrodzenia'],
    ['Bramy', 'bramy'],
  ]],
  ['Drobne prace', 'drobne-prace', [
    ['Montaż mebli i półek', 'montaz-mebli'],
    ['Regulacja drzwi i okien', 'regulacja-drzwi'],
    ['Drobne naprawy', 'drobne-naprawy'],
    ['Poprawki malarskie', 'poprawki-malarskie'],
  ]],
];

// ---------- Kategorie materiałów (dla hurtowni) ----------
const MATERIAL_TREE = [
  ['Materiały murowe i konstrukcyjne', 'mat-murowe', []],
  ['Pokrycia dachowe', 'mat-dachowe', []],
  ['Izolacje i chemia budowlana', 'mat-izolacje', []],
  ['Wykończenie wnętrz', 'mat-wykonczenie', []],
  ['Instalacje sanitarne i grzewcze', 'mat-sanitarne', []],
  ['Elektryka i teletechnika', 'mat-elektryka', []],
  ['Kostka, bruk i ogrodzenia', 'mat-kostka-ogrodzenia', []],
];

// ---------- Pola formularza zależne od kategorii (pkt 4) ----------
const FIELDS = {
  'ogrodzenia': [
    ['Długość ogrodzenia', 'dlugosc', 'number', 'mb', null, 'Długość w metrach bieżących', 1],
    ['Wysokość', 'wysokosc', 'number', 'm', null, null, 0],
    ['Rodzaj ogrodzenia', 'rodzaj', 'select', null, 'Panelowe|Siatka|Murowane|Drewniane|Metalowe kute', null, 0],
    ['Liczba bram i furtek', 'bramy', 'number', 'szt.', null, null, 0],
  ],
  'bruk-kostka': [
    ['Powierzchnia', 'powierzchnia', 'number', 'm²', null, 'Powierzchnia do ułożenia', 1],
    ['Rodzaj kostki', 'rodzaj_kostki', 'select', null, 'Betonowa|Granitowa|Klinkierowa|Płyty tarasowe', null, 0],
    ['Obciążenie', 'obciazenie', 'select', null, 'Ruch pieszy|Samochód osobowy|Samochód ciężarowy', null, 0],
    ['Czy potrzebne odwodnienie', 'odwodnienie', 'select', null, 'Tak|Nie|Nie wiem', null, 0],
  ],
  'izolacja-ocieplenie': [
    ['Powierzchnia ścian', 'powierzchnia_scian', 'number', 'm²', null, 'Łączna powierzchnia ścian do ocieplenia', 1],
    ['Powierzchnia otworów', 'powierzchnia_otworow', 'number', 'm²', null, 'Okna i drzwi — zostaną odjęte od powierzchni robót', 0],
    ['Liczba kondygnacji', 'kondygnacje', 'number', null, null, 'Wpływa na rusztowanie', 0],
    ['Grubość izolacji', 'grubosc', 'number', 'cm', null, null, 0],
    ['Rodzaj izolacji', 'rodzaj_izolacji', 'select', null, 'Styropian|Wełna mineralna|Styropian grafitowy|Do ustalenia', null, 0],
  ],
  'elektryka': [
    ['Powierzchnia lokalu', 'powierzchnia', 'number', 'm²', null, null, 0],
    ['Liczba punktów elektrycznych', 'punkty', 'number', 'szt.', null, 'Gniazdka, włączniki, oświetlenie', 0],
    ['Rzut z planowanymi punktami', 'rzut', 'file', null, null, 'Możesz dołączyć rzut lub szkic', 0],
    ['Zakres', 'zakres_prac', 'select', null, 'Nowa instalacja|Wymiana instalacji|Rozbudowa|Naprawa', null, 0],
  ],
  'pokrycie-dachu': [
    ['Powierzchnia połaci', 'powierzchnia_polaci', 'number', 'm²', null, null, 1],
    ['Kąt nachylenia', 'kat', 'number', '°', null, null, 0],
    ['Rodzaj pokrycia', 'rodzaj_pokrycia', 'select', null, 'Dachówka ceramiczna|Dachówka betonowa|Blachodachówka|Blacha na rąbek|Papa|Gont', null, 0],
    ['Liczba okien dachowych', 'okna_dachowe', 'number', 'szt.', null, null, 0],
  ],
  'lazienki': [
    ['Powierzchnia łazienki', 'powierzchnia', 'number', 'm²', null, null, 1],
    ['Powierzchnia płytek', 'powierzchnia_plytek', 'number', 'm²', null, 'Ściany i podłoga', 0],
    ['Zakres', 'zakres_prac', 'select', null, 'Remont kompleksowy|Tylko płytki|Tylko instalacje|Wymiana armatury', null, 0],
    ['Przenoszenie instalacji', 'instalacje', 'select', null, 'Tak|Nie|Nie wiem', null, 0],
  ],
  'malowanie-wnetrz': [
    ['Powierzchnia ścian i sufitów', 'powierzchnia', 'number', 'm²', null, null, 1],
    ['Liczba pomieszczeń', 'pomieszczenia', 'number', 'szt.', null, null, 0],
    ['Przygotowanie podłoża', 'przygotowanie', 'select', null, 'Gotowe do malowania|Gładzie|Gruntowanie|Usuwanie starej farby', null, 0],
  ],
  'podlogi': [
    ['Powierzchnia', 'powierzchnia', 'number', 'm²', null, null, 1],
    ['Rodzaj podłogi', 'rodzaj', 'select', null, 'Panele|Deska warstwowa|Winyl|Płytki|Wylewka', null, 0],
    ['Czy potrzebne wyrównanie', 'wyrownanie', 'select', null, 'Tak|Nie|Nie wiem', null, 0],
  ],
  'montaz-mebli': [
    ['Co trzeba zmontować', 'co_montaz', 'textarea', null, null, 'Np. szafa 2 m, 3 półki, komoda', 1],
    ['Liczba elementów', 'liczba', 'number', 'szt.', null, null, 0],
  ],
  'drobne-naprawy': [
    ['Opis usterki', 'opis_usterki', 'textarea', null, null, 'Co dokładnie jest do naprawienia', 1],
    ['Pilność', 'pilnosc', 'select', null, 'W tym tygodniu|W tym miesiącu|Termin dowolny', null, 0],
  ],
  'fundamenty': [
    ['Powierzchnia zabudowy', 'powierzchnia_zabudowy', 'number', 'm²', null, null, 1],
    ['Rodzaj fundamentu', 'rodzaj', 'select', null, 'Ławy fundamentowe|Płyta fundamentowa|Do ustalenia', null, 0],
    ['Czy jest projekt', 'projekt', 'select', null, 'Tak|Nie|W przygotowaniu', null, 0],
  ],
  'murowanie': [
    ['Powierzchnia ścian', 'powierzchnia_scian', 'number', 'm²', null, null, 1],
    ['Materiał', 'material', 'select', null, 'Pustak ceramiczny|Beton komórkowy|Silikat|Keramzyt|Do ustalenia', null, 0],
    ['Liczba kondygnacji', 'kondygnacje', 'number', null, null, null, 0],
  ],
};

const DEFAULT_FIELDS = [
  ['Szacowany zakres', 'zakres_ogolny', 'textarea', null, null, 'Opisz zakres, jeśli znasz wymiary — podaj je tutaj', 0],
  ['Powierzchnia lub ilość', 'ilosc_ogolna', 'number', null, null, 'Jeśli znasz — np. m², mb, szt.', 0],
];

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
  seedTree(WORK_TREE, 'work');
  seedTree(MATERIAL_TREE, 'material');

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
