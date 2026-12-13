# Budujemy — platforma budowlana

Platforma łącząca **klientów**, **wykonawców** i **hurtownie budowlane**: od drobnych napraw po budowę domu
od podstaw. Klient publikuje ogłoszenie ze zdjęciami i wymiarami, wykonawcy z pasującej branży i okolicy
składają wyceny, równolegle lokalne hurtownie wyceniają materiały. Klient porównuje, akceptuje i otrzymuje
dane kontaktowe. Zaakceptowana wycena zostaje w historii.

To jest **działająca wersja robocza (Etap 2)** — kompletny przepływ dla trzech ról plus panel administratora.

## Uruchomienie

```bash
npm install
npm run seed      # kategorie, podpowiedzi, miejscowości i konta demonstracyjne
npm run demo      # scenariusz pokazowy: zlecenie z dwiema wycenami prac i wyceną materiałów
npm start         # http://localhost:3000
```

Reset bazy wraz z ponownym zasiewem i scenariuszem pokazowym: `npm run reset`.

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
osobną akceptację hurtowni, opinie oraz bezpośrednie linki do chronionych zasobów. Sprawdza też podpowiedzi
kategorii, dziedziczenie ich po kategorii nadrzędnej, podgląd zasięgu i panel podpowiedzi administratora.
Aktualnie **68/68**.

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

## Zakres: cała budowlanka w jednym katalogu

**7 działów, 49 rodzajów prac** — od wykopu i fundamentów, przez stan surowy, dach, elewację
i wykończenia, po instalacje, zagospodarowanie terenu i drobne usługi.

Katalog jest celowo krótki. Lepiej mniej kategorii niż bałagan: nietypowa robota wchodzi
w najbliższy dział, a o szczegółach i tak decyduje opis klienta i pytania w formularzu.
Dlatego nie ma osobnych gałęzi na każdą odmianę jednej pracy — zamiast tego każda kategoria
ma komplet słów, którymi klient naprawdę szuka („wallbox”, „velux”, „kontener na gruz”,
„czyste powietrze”), więc wyszukiwarka i tak trafia we właściwe miejsce.

Instalacje są rozbite na fachy, bo hydraulik, elektryk i firma od fotowoltaiki to trzy różne zawody:

| Dział | Kategorie |
|---|---|
| Budowa od podstaw (6) | roboty ziemne, fundamenty, murowanie i stropy, stan surowy, wyburzenia, izolacje przeciwwilgociowe |
| Dachy (6) | więźba, pokrycie, dachy płaskie i papa, rynny i obróbki, ocieplenie poddasza, remont i naprawa |
| Elewacje i ocieplenia (5) | ocieplenie ścian, tynki elewacyjne, malowanie, okładziny, renowacja i czyszczenie |
| Remonty i wykończenia (9) | remont pod klucz, gładzie, malowanie wnętrz, płytki, podłogi, wylewki, zabudowa g-k, łazienki, okna i drzwi |
| Instalacje i przyłącza (10) | elektryka, wod-kan, ogrzewanie i kotły, pompy ciepła, fotowoltaika, gaz, wentylacja i klimatyzacja, teletechnika, przyłącza i szamba, awarie |
| Prace wokół domu (7) | kostka brukowa, tarasy, ogrodzenia, altany i wiaty, ogród i nawadnianie, odwodnienia, wycinka drzew |
| Drobne prace (6) | montaż mebli i AGD, wieszanie, drobna hydraulika, drobna elektryka, naprawy i poprawki, sprzątanie i wywóz gruzu |

Każda z 49 podkategorii ma **własne pytania w formularzu** (168 pól) i **własne podpowiedzi**
(378 wpisów, z dziedziczeniem po dziale). Fotowoltaika pyta o roczne zużycie prądu z rachunku,
pompa ciepła o obecne źródło ciepła i rodzaj grzejników, ogrodzenie o metry bieżące i liczbę bram.

**Żeby wybór kategorii był szybki:**

- działy zwinięte do nagłówków z licznikiem — widać całość na jednym ekranie;
- wyszukiwarka działająca też na słowach, którymi klient naprawdę szuka: „prąd” znajduje elektrykę
  i fotowoltaikę, „hydraulik” wod-kan, „kafelki” płytki, „czyste powietrze” pompy ciepła
  i ocieplenie, „ikea” montaż mebli, „przecieka” remont dachu;
- wyszukiwarka ignoruje polskie znaki, więc „pompa ciepla” działa tak samo jak „pompa ciepła”;
- rząd skrótów do najczęściej wybieranych prac;
- ta sama wyszukiwarka przy wyborze specjalizacji wykonawcy i kategorii hurtowni.

## Zasada nadrzędna: podpowiedź nigdy nie blokuje

Platforma działa jak giełda ogłoszeń — ma być szybka i nie ma prawa stanąć okoniem, gdy ktoś
wypełni formularz inaczej, niż się spodziewamy. Dlatego:

- **Zlecenie wystawisz bez tytułu, bez opisu, bez miejscowości i bez wymiarów.** Brakujący tytuł
  składamy z kategorii i miejscowości, brak miejscowości opisujemy wprost. Braki wracają jako
  jedna szara podpowiedź na gotowym ogłoszeniu, nie jako czerwony błąd przy wysyłaniu.
- **Wycena wyjdzie bez ceny, bez wariantu i bez rozpiski.** Wykonawca, który dopiero jedzie na
  pomiar, wysyła ofertę z samym terminem; klient widzi wtedy „cena do ustalenia”.
- **Hurtownia może podać samą cenę kompletu** zamiast rozpisywać pozycję po pozycji. Kwota wpisana
  ręcznie wygrywa z sumą pozycji — uwzględnia rabaty i pakiety, o których nic nie wiemy.
- **Twoja arytmetyka jest ważniejsza od naszej.** Kolumny „Do zakupu” i „Wartość” podpowiadamy
  szarym placeholderem (160 m² + 5% → 168; 160 × 90 → 14 400), ale są to zwykłe pola do wpisania.
  Wpisana liczba trafia do bazy dokładnie taka, jaka jest — także gdy wykonawca liczy ryczałtem,
  kupuje pełne paczki albo stosuje własny narzut. Nic nie jest po cichu „poprawiane”.
- **Miernik kompletności i kalkulatory są doradcze.** Mówią, co podniesie jakość wycen, i wprost
  informują, że ogłoszenie wyjdzie na każdym poziomie wypełnienia.

Testy `Puste zlecenie też się wystawia`, `Wycena bez ceny i bez rozpiski też wychodzi`,
`Wpisana wartość 15 000 zł nie została poprawiona na 14 400 zł` i `Wpisana ilość do zakupu 170
wygrywa z wyliczonym 168` pilnują, żeby to się nie zepsuło przy kolejnych zmianach.

## Ułatwienia dla wykonawcy: szablony wycen

Wykonawca, który robi dwadzieścia podobnych wycen, nie musi za każdym razem rozpisywać tego samego:

- Pod każdą własną wyceną z rozpiską pojawia się karta **„Zapisz tę wycenę jako szablon”** —
  zapisuje warianty, ceny, termin, zakres, koszty dodatkowe i całą rozpiskę razem z ilościami,
  zapasem i stawkami.
- Na formularzu wyceny panel **„Twoje szablony wycen”** pozwala wstawić gotową rozpiskę jednym
  kliknięciem. Szablony z kategorii tego zlecenia są oznaczone „pasuje do kategorii” i idą na górę.
- **Szablon tylko podpowiada.** Wypełnia pola wartościami startowymi i na tym kończy się jego rola:
  każda liczba zostaje zwykłym polem do zmiany, wiersze można kasować i dopisywać, a obok jest
  link „Zacznij od pustego formularza”. Nic nie sprawdza, czy wysłana wycena zgadza się z szablonem.
- Szablony są prywatne — widzi je tylko ich właściciel, klient nigdy. Lista z licznikiem użyć
  i usuwaniem siedzi pod `/wykonawca/szablony`.

## Porządek na tablicy wykonawcy

Wykonawca zagląda na tablicę codziennie, a sporej części zleceń po prostu nie weźmie. Dwa filtry
robią z tego listę, którą da się przejrzeć przy kawie:

- **„Nie interesuje mnie”** przy każdym zleceniu — znika z jego listy od razu. To filtr wyłącznie
  osobisty: klient i pozostali wykonawcy widzą ogłoszenie bez zmian, nikt nie dostaje sygnału,
  że ktoś je schował. Schowane zlecenia siedzą pod **„Ukryte przeze mnie (N)”** i wracają jednym
  kliknięciem; otwarte z linku pokazują adnotację, że są ukryte.
- **„Ukryj te, które już wyceniłem”** — po kilku tygodniach to połowa tablicy.

Hurtownia ma dokładnie to samo na liście zapytań materiałowych.

## Ułatwienia dla klienta przy wystawianiu zlecenia

Klient rzadko wie, co wykonawca musi usłyszeć, żeby wycenić pracę. Formularz prowadzi go za rękę
— ale wyłącznie podpowiada:

- **Podpowiedzi zależne od kategorii** — obok formularza cztery sekcje: co zmierzyć, jakie zdjęcia zrobić,
  o co wykonawcy i tak zapytają, oraz na co uważać przy porównywaniu ofert. Treści siedzą w bazie
  (`category_tips`), administrator edytuje je w `/admin/podpowiedzi`, a podkategoria bez własnych
  podpowiedzi dziedziczy brakujące sekcje po kategorii nadrzędnej.
- **Wzór opisu** — gotowy szkielet opisu dla danej kategorii, wstawiany do pola jednym kliknięciem;
  klient uzupełnia tylko nawiasy.
- **Miernik kompletności** — pokazuje, ile brakuje do dobrego ogłoszenia i co konkretnie dodać.
  Ogłoszenie ze zdjęciami i wymiarami dostaje konkretne ceny zamiast szerokich widełek.
- **Wyliczenia pomocnicze** — na bieżąco liczy powierzchnię robót (ściany minus otwory), zapas materiału,
  liczbę przęseł ogrodzenia. Nie trafiają do ogłoszenia, służą tylko do kontroli, czy wymiary mają sens.
- **Podgląd zasięgu** — jeszcze przed publikacją klient widzi, ilu wykonawców i ile hurtowni dostanie
  powiadomienie w wybranej miejscowości. Liczone tymi samymi regułami, co faktyczna wysyłka.
- **Porównanie ofert** oznacza najtańszą propozycję **w obrębie tego samego wariantu** i pokazuje różnicę
  procentową — oferta z materiałami wykonawcy nie jest zestawiana z ofertą na samą robociznę.
- **Wydruk oferty** — każdą wycenę można wydrukować albo zapisać do PDF przez okno drukowania przeglądarki,
  z arkuszem stylów przygotowanym pod papier.
- **Wyszukiwarka tablicy zleceń** — wykonawca i hurtownia filtrują ogłoszenia po treści (tytuł, opis,
  miejscowość, kategoria, lista materiałów) obok zakładek „Dopasowane do mnie” i „Wszystkie zlecenia”.

## Zasady widoczności danych

Wszystkie reguły są w `src/lib/access.js` i sprawdzane na serwerze przy każdej operacji — także przy
bezpośrednim wejściu z linku:

- klient widzi wyłącznie własne ogłoszenia i skierowane do nich oferty,
- **zlecenie nie jest nigdzie wysyłane — jest wystawione na platformie i widzi je każdy zalogowany
  wykonawca**; kategorie i promień z profilu ustawiają zakładkę „dopasowane do mnie" i decydują o tym,
  kto dostanie powiadomienie, a nie o dostępie,
- tak samo zapytanie materiałowe widzi każda zalogowana hurtownia,
- osoba niezalogowana nie zobaczy żadnego ogłoszenia ani zdjęcia,
- dane identyfikacyjne i kontaktowe oferenta odsłaniają się po akceptacji oferty (albo gdy klient sam
  zaprosił firmę do wyceny — zna ją wtedy z katalogu),
- zdjęcia idą przez `/zdjecie/:id`, które sprawdza uprawnienia; katalog `uploads/` nie jest serwowany statycznie.

## Dokumentacja

- `docs/01-zakres-i-status.md` — co jest zrobione, punkt po punkcie względem specyfikacji
- `docs/02-wdrozenie-i-koszty.md` — hosting, etapy, wycena, koszty miesięczne, przekazanie projektu
- `docs/03-bezpieczenstwo-i-dane.md` — ochrona danych, dostęp, usuwanie kont, kopie zapasowe
- `docs/screenshots/` — zrzuty ekranu wszystkich paneli (desktop i telefon)
