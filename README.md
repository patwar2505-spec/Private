# Budujemy — platforma budowlana

Platforma łącząca **klientów**, **wykonawców** i **hurtownie budowlane**: od drobnych napraw po budowę domu
od podstaw. Klient publikuje ogłoszenie ze zdjęciami i wymiarami, wykonawcy z pasującej branży i okolicy
składają wyceny, równolegle lokalne hurtownie wyceniają materiały. Klient porównuje, akceptuje i otrzymuje
dane kontaktowe. Zaakceptowana wycena zostaje w historii.

To jest **działająca wersja robocza (Etap 2)** — kompletny przepływ dla trzech ról plus panel administratora.

## Uruchomienie

```bash
npm install
npm run seed      # kategorie, miejscowości i konta demonstracyjne
npm start         # http://localhost:3000
```

Reset bazy wraz z ponownym zasiewem: `npm run reset`.

### Konta demonstracyjne (hasło `demo1234`)

| E-mail | Rola | Uwagi |
|---|---|---|
| `klient@platforma.test` | Klient | Anna Kowalska |
| `klient2@platforma.test` | Klient | drugie konto — do sprawdzenia izolacji danych |
| `wykonawca@platforma.test` | Wykonawca | ZIELBUD, obszar **Rybnik + 109 km** |
| `dekarz@platforma.test` | Wykonawca | DACH-MAZUR, Żory + 60 km |
| `zlotarak@platforma.test` | Wykonawca | osoba prywatna, drobne prace |
| `hurtownia@platforma.test` | Hurtownia | BUDMAX, Rybnik + 80 km |
| `hurtownia2@platforma.test` | Hurtownia | DOMBUD, Gliwice + 70 km |
| `admin@platforma.test` | Administrator | kategorie, konta, moderacja |

## Testy warunków odbioru

```bash
npm start            # w jednym terminalu
npm test             # w drugim
```

`tests/e2e.js` przechodzi przez scenariusze z punktu 14 specyfikacji: publikację zlecenia, brak dostępu
drugiego klienta, dopasowanie obszaru „Rybnik + 109 km”, powiadomienia, zaproszenie do wyceny, równoległe
wyceny wykonawcy i hurtowni, izolację ofert, akceptację z ujawnieniem kontaktu, odrzucenie z powodem,
osobną akceptację hurtowni, opinie oraz bezpośrednie linki do chronionych zasobów. Aktualnie **51/51**.

## Technologia

- **Node.js + Express** — serwer i widoki renderowane po stronie serwera (EJS)
- **SQLite** (`better-sqlite3`) — baza w jednym pliku; schemat w `src/lib/schema.sql` przenosi się
  na PostgreSQL bez zmian w logice
- Sesje w ciasteczku `HttpOnly`, hasła hashowane `scrypt`
- Zero zależności frontendowych — CSS i odrobina JavaScriptu bez frameworka

## Struktura

```
src/
  server.js              punkt wejścia, middleware, montowanie tras
  lib/
    schema.sql           pełny schemat bazy z komentarzami do punktów specyfikacji
    db.js                połączenie i migracja schematu
    auth.js              hasła, sesje, requireRole
    access.js            JEDNO miejsce z regułami widoczności danych (pkt 2, 6, 9, 14)
    geo.js               promień w linii prostej, format „Rybnik + 109 km”
    notify.js            powiadomienia i dopasowanie kont do ogłoszeń
    repo.js              zapytania wspólne dla paneli
    upload.js            przyjmowanie plików
    seed.js              kategorie, miejscowości, konta demo
  routes/                public, auth, photos, client, contractor, wholesaler, admin
  views/                 widoki EJS per rola
public/                  CSS i JS serwowane pod /static
uploads/                 pliki użytkowników — serwowane WYŁĄCZNIE przez /zdjecie/:id z kontrolą dostępu
docs/                    dokumentacja, zrzuty ekranu, wycena
tests/e2e.js             testy warunków odbioru
```

## Zasady widoczności danych

Wszystkie reguły są w `src/lib/access.js` i sprawdzane na serwerze przy każdej operacji — także przy
bezpośrednim wejściu z linku:

- klient widzi wyłącznie własne ogłoszenia i skierowane do nich oferty,
- wykonawca widzi zlecenia pasujące do jego kategorii i promienia oraz własne zaproszenia i oferty,
- hurtownia widzi zapytania materiałowe ze swojego obszaru dostaw,
- dane identyfikacyjne i kontaktowe oferenta odsłaniają się po akceptacji oferty (albo gdy klient sam
  zaprosił firmę do wyceny — zna ją wtedy z katalogu),
- zdjęcia idą przez `/zdjecie/:id`, które sprawdza uprawnienia; katalog `uploads/` nie jest serwowany statycznie.

## Dokumentacja

- `docs/01-zakres-i-status.md` — co jest zrobione, punkt po punkcie względem specyfikacji
- `docs/02-wdrozenie-i-koszty.md` — hosting, etapy, wycena, koszty miesięczne, przekazanie projektu
- `docs/03-bezpieczenstwo-i-dane.md` — ochrona danych, dostęp, usuwanie kont, kopie zapasowe
- `docs/screenshots/` — zrzuty ekranu wszystkich paneli (desktop i telefon)
