PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- ============ KONTA ============
-- Jedno konto = jedna rola (pkt 2 specyfikacji)
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  role          TEXT NOT NULL CHECK (role IN ('client','contractor','wholesaler','admin')),
  email         TEXT NOT NULL UNIQUE,
  pass_hash     TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  phone         TEXT,
  is_blocked    INTEGER NOT NULL DEFAULT 0,
  deleted_at    TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id         TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  expires_at TEXT NOT NULL
);

-- Profil wykonawcy / hurtowni: obszar dzialania, opis, zasieg
CREATE TABLE IF NOT EXISTS profiles (
  user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  entity_type  TEXT NOT NULL DEFAULT 'company' CHECK (entity_type IN ('company','person')),
  display_name TEXT NOT NULL,
  nip          TEXT,
  description  TEXT,
  city         TEXT,
  lat          REAL,
  lon          REAL,
  radius_km    INTEGER NOT NULL DEFAULT 30,
  alerts_on    INTEGER NOT NULL DEFAULT 1,
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============ KATEGORIE (pkt 3) ============
CREATE TABLE IF NOT EXISTS categories (
  id        INTEGER PRIMARY KEY,
  parent_id INTEGER REFERENCES categories(id) ON DELETE CASCADE,
  kind      TEXT NOT NULL DEFAULT 'work' CHECK (kind IN ('work','material')),
  name      TEXT NOT NULL,
  slug      TEXT NOT NULL UNIQUE,
  sort      INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  -- Slowa, ktorych klient szuka, a ktore nie sa w nazwie: prad, hydraulik, kafelki
  keywords  TEXT
);

-- Specjalizacje wykonawcy / kategorie materialow hurtowni
CREATE TABLE IF NOT EXISTS profile_categories (
  user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, category_id)
);

-- Pola formularza zalezne od kategorii (pkt 4)
CREATE TABLE IF NOT EXISTS category_fields (
  id          INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  label       TEXT NOT NULL,
  name        TEXT NOT NULL,
  type        TEXT NOT NULL DEFAULT 'number' CHECK (type IN ('number','text','select','textarea','file')),
  unit        TEXT,
  options     TEXT,
  hint        TEXT,
  is_required INTEGER NOT NULL DEFAULT 0,
  sort        INTEGER NOT NULL DEFAULT 0
);

-- ============ OGLOSZENIA (pkt 4) ============
CREATE TABLE IF NOT EXISTS listings (
  id               INTEGER PRIMARY KEY,
  client_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category_id      INTEGER NOT NULL REFERENCES categories(id),
  title            TEXT NOT NULL,
  description      TEXT,
  city             TEXT NOT NULL,
  lat              REAL,
  lon              REAL,
  address_private  TEXT,                -- nigdy na listach publicznych
  preferred_term   TEXT,
  needs_measurement INTEGER NOT NULL DEFAULT 0,
  wants_materials  INTEGER NOT NULL DEFAULT 0,
  materials_list   TEXT,
  status           TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft','open','work_closed','closed','cancelled')),
  material_status  TEXT NOT NULL DEFAULT 'none'
                   CHECK (material_status IN ('none','open','closed')),
  created_at       TEXT NOT NULL DEFAULT (datetime('now')),
  published_at     TEXT
);

CREATE TABLE IF NOT EXISTS listing_answers (
  id         INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  field_id   INTEGER NOT NULL REFERENCES category_fields(id) ON DELETE CASCADE,
  value      TEXT
);

-- Zdjecia: ogloszen, ofert, galerii realizacji. Serwowane przez kontroler z kontrola dostepu.
CREATE TABLE IF NOT EXISTS photos (
  id            INTEGER PRIMARY KEY,
  listing_id    INTEGER REFERENCES listings(id) ON DELETE CASCADE,
  offer_id      INTEGER REFERENCES offers(id) ON DELETE CASCADE,
  gallery_user  INTEGER REFERENCES users(id) ON DELETE CASCADE,
  stored_name   TEXT NOT NULL,
  original_name TEXT,
  mime          TEXT,
  caption       TEXT,
  is_hidden     INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============ ZAPROSZENIA DO WYCENY (pkt 6) ============
CREATE TABLE IF NOT EXISTS invitations (
  id            INTEGER PRIMARY KEY,
  listing_id    INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  client_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contractor_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','declined','offered')),
  message       TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (listing_id, contractor_id)
);

-- ============ OFERTY (pkt 7, 8, 9) ============
CREATE TABLE IF NOT EXISTS offers (
  id             INTEGER PRIMARY KEY,
  number         TEXT NOT NULL UNIQUE,          -- numer do powolania sie w historii
  listing_id     INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  offerer_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  offer_kind     TEXT NOT NULL CHECK (offer_kind IN ('work','material')),
  estimate_type  TEXT NOT NULL DEFAULT 'orientacyjna'
                 CHECK (estimate_type IN ('orientacyjna','koncowa')),
  term           TEXT,
  valid_until    TEXT,
  scope          TEXT,
  extra_costs    TEXT,                          -- rusztowanie, transport, wywoz gruzu
  delivery_cost  REAL,
  delivery_term  TEXT,
  availability   TEXT,
  status         TEXT NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending','accepted','rejected','superseded','withdrawn')),
  version        INTEGER NOT NULL DEFAULT 1,
  parent_offer_id INTEGER REFERENCES offers(id) ON DELETE SET NULL,
  reject_reason  TEXT,
  from_invitation INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL DEFAULT (datetime('now')),
  decided_at     TEXT
);

-- Warianty wyceny wykonawcy: robocizna z materialami / sama robocizna / oba
CREATE TABLE IF NOT EXISTS offer_variants (
  id          INTEGER PRIMARY KEY,
  offer_id    INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  variant     TEXT NOT NULL CHECK (variant IN ('labor_materials','labor_only','material_supply')),
  price_min   REAL,
  price_max   REAL,
  is_range    INTEGER NOT NULL DEFAULT 0,
  scope       TEXT,
  sort        INTEGER NOT NULL DEFAULT 0
);

-- Rozpiska: ilosci, zapas, stawki, zalozenia (pkt 7) oraz pozycje materialowe (pkt 8)
CREATE TABLE IF NOT EXISTS offer_items (
  id          INTEGER PRIMARY KEY,
  offer_id    INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  variant_id  INTEGER REFERENCES offer_variants(id) ON DELETE CASCADE,
  item_group  TEXT NOT NULL DEFAULT 'labor' CHECK (item_group IN ('labor','material','extra')),
  name        TEXT NOT NULL,
  params      TEXT,
  qty         REAL,
  unit        TEXT,
  waste_pct   REAL,
  qty_to_buy  REAL,
  unit_price  REAL,
  total       REAL,
  assumptions TEXT,
  availability TEXT,
  substitute  TEXT,
  tbd_after_measurement INTEGER NOT NULL DEFAULT 0,
  sort        INTEGER NOT NULL DEFAULT 0
);

-- ============ OPINIE (pkt 10) ============
CREATE TABLE IF NOT EXISTS reviews (
  id         INTEGER PRIMARY KEY,
  offer_id   INTEGER NOT NULL UNIQUE REFERENCES offers(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  author_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    TEXT,
  is_hidden  INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============ POWIADOMIENIA (pkt 5) ============
CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  is_read    INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ============ MODERACJA (pkt 2, 10) ============
CREATE TABLE IF NOT EXISTS reports (
  id          INTEGER PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('listing','photo','review','profile')),
  target_id   INTEGER NOT NULL,
  reporter_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reason      TEXT,
  status      TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','resolved','rejected')),
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Podpowiedzi dla klienta przy wystawianiu zlecenia w danej kategorii.
-- Kategoria bez wlasnych podpowiedzi dziedziczy je po kategorii nadrzednej.
CREATE TABLE IF NOT EXISTS category_tips (
  id          INTEGER PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  tip_type    TEXT NOT NULL CHECK (tip_type IN ('measure','photo','question','warning','template')),
  text        TEXT NOT NULL,
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_tips_category ON category_tips(category_id, tip_type);

-- Slownik miejscowosci do liczenia promienia w linii prostej (pkt 5)
CREATE TABLE IF NOT EXISTS cities (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  voivodeship TEXT,
  lat         REAL NOT NULL,
  lon         REAL NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_listings_status   ON listings(status, category_id);
CREATE INDEX IF NOT EXISTS idx_listings_client   ON listings(client_id);
CREATE INDEX IF NOT EXISTS idx_offers_listing    ON offers(listing_id, offer_kind, status);
CREATE INDEX IF NOT EXISTS idx_offers_offerer    ON offers(offerer_id);
CREATE INDEX IF NOT EXISTS idx_notif_user        ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_photos_listing    ON photos(listing_id);

-- Szablony wycen wykonawcy (i hurtowni): zapisana rozpiska, z której można
-- złożyć kolejną wycenę bez przepisywania wszystkiego od nowa.
-- Szablon tylko PODPOWIADA treść formularza — po wstawieniu każde pole
-- pozostaje zwykłym polem do zmiany, a wysłanie wyceny nigdy go nie wymaga.
CREATE TABLE IF NOT EXISTS offer_templates (
  id            INTEGER PRIMARY KEY,
  owner_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  category_id   INTEGER REFERENCES categories(id),
  estimate_type TEXT,
  term          TEXT,
  scope         TEXT,
  extra_costs   TEXT,
  payload       TEXT NOT NULL,            -- JSON: warianty i pozycje rozpiski
  used_count    INTEGER NOT NULL DEFAULT 0,
  last_used_at  TEXT,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_templates_owner ON offer_templates(owner_id);

-- Zlecenia ukryte przez konkretnego wykonawcę albo hurtownię.
-- Czysto osobisty filtr widoku: nie dotyka ogłoszenia, nie widzi go klient
-- ani inni wykonawcy. „Tego nie chcę” ma znaczyć tyle, że znika z MOJEJ listy.
CREATE TABLE IF NOT EXISTS hidden_listings (
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, listing_id)
);
CREATE INDEX IF NOT EXISTS idx_hidden_user ON hidden_listings(user_id);
