# Zakres i status — punkt po punkcie względem specyfikacji

Legenda: **[G]** gotowe i przetestowane · **[C]** częściowo, działa w podstawowym zakresie · **[P]** poza tym etapem

## 0. Zasada przekrojowa: nic nie blokuje wysłania

Platforma ma działać jak giełda ogłoszeń — intuicyjnie i bez stawiania oporu. Podpowiedzi,
kalkulatory i miernik kompletności **doradzają, ale nigdy nie przerywają zapisu**:

- **[G]** Zlecenie wychodzi bez tytułu, opisu, miejscowości, zdjęć i wymiarów. Brakujący tytuł
  jest składany z kategorii i miejscowości, brak miejscowości opisany wprost („miejscowość nieokreślona”).
- **[G]** Wycena wykonawcy wychodzi bez wybranego wariantu, bez ceny i bez rozpiski — klient
  widzi wtedy „cena do ustalenia”, a wykonawca dosyła kwotę w kolejnej wersji oferty.
- **[G]** Hurtownia może podać samą cenę kompletu zamiast rozpisywać pozycje; cena wpisana ręcznie
  jest ważniejsza niż suma pozycji.
- **[G]** Liczby wpisane przez oferenta mają pierwszeństwo przed naszym wzorem. Kolumny „Do zakupu”
  i „Wartość” to pola do wpisania z szarą podpowiedzią (160 + 5% → 168, 160 × 90 → 14 400);
  co wpisze wykonawca, to trafia do bazy i na wydruk — bez cichego poprawiania.
- **[G]** Braki wracają po zapisie jako jedna szara podpowiedź (`alert-tip`), nigdy jako błąd.

## 2. Konta i uprawnienia
- **[G]** Jedno konto = jedna rola. Rejestracja wybiera rolę, próba wejścia do cudzego panelu kończy się odmową (403).
- **[G]** Klient: wyłącznie własne ogłoszenia i oferty do nich; katalog wykonawców; zapraszanie; porównanie; akceptacja; odrzucenie; opinie.
- **[G]** Wykonawca: wszystkie wystawione zlecenia po zalogowaniu, z zakładką „dopasowane do mnie" wg kategorii i obszaru; zaproszenia, własne oferty i statusy, profil, galeria realizacji.
- **[G]** Tablica zleceń ma wyszukiwarkę po treści (tytuł, opis, miejscowość, kategoria, lista materiałów), działającą na obu zakładkach.
- **[G]** Szablony wycen: wykonawca zapisuje gotową wycenę (warianty, ceny, warunki, cała rozpiska) i wstawia ją przy kolejnym zleceniu jednym kliknięciem. Szablon wyłącznie wypełnia formularz wartościami startowymi — każde pole zostaje do zmiany, a wysłanie wyceny nigdy go nie wymaga. Szablony są prywatne, klient ich nie widzi.
- **[G]** Hurtownia: wszystkie wystawione zapytania materiałowe, z zakładką „w moim obszarze"; własne wyceny i statusy, ustawienia.
- **[G]** Administrator: kategorie, konta (blokada, usunięcie), moderacja ogłoszeń i opinii.
- **[G]** Uprawnienia sprawdzane na serwerze przy każdej operacji, także przy bezpośrednim otwarciu linku lub pliku — pokryte testami.

## 3. Kategorie prac
- **[G]** Katalog obejmuje całą budowlankę: **7 działów i 49 podkategorii** — budowa od podstaw,
  dachy, elewacje i ocieplenia, remonty i wykończenia, instalacje i przyłącza, prace wokół domu,
  drobne prace.
- **[G]** Katalog jest celowo krótki. Lepiej mniej kategorii niż bałagan: nietypowa robota wchodzi
  w najbliższy dział, a szczegóły i tak idą z opisu klienta. Zamiast setek gałęzi każda kategoria ma
  komplet słów, którymi klient naprawdę szuka („wallbox”, „velux”, „kontener na gruz”), więc
  wyszukiwarka i tak trafia we właściwe miejsce.
- **[G]** Instalacje rozbite na fachy, nie wrzucone do jednego worka — elektryka, wod-kan, ogrzewanie
  i kotły, pompy ciepła, fotowoltaika, gaz, wentylacja i klimatyzacja, teletechnika, przyłącza i szamba,
  awarie. Hydraulik, elektryk i firma od fotowoltaiki to trzy różne zawody i klient szuka ich osobno.
- **[G]** Katalog materiałowy dla hurtowni: 8 działów bez podkategorii — hurtownia i tak wycenia
  pozycja po pozycji, więc głębsze drzewo tylko przeszkadzało.
- **[G]** Administrator dodaje kategorie i podkategorie oraz je włącza i wyłącza.
- **[G]** Osobne drzewo kategorii materiałowych dla hurtowni.
- **[G]** Oznaczenie „Firma” / „Osoba prywatna” widoczne w katalogu, na profilu i przy ofercie.
- **[C]** Zmiana nazwy kategorii z poziomu panelu działa; zmiana kolejności i przenoszenie między gałęziami — do dołożenia.

## 4. Dodawanie ogłoszenia
- **[G]** Wybór kategorii, miejscowość, opis, zdjęcia, preferowany termin.
- **[G]** Formularz dopasowany do kategorii: ogrodzenia pytają o metry bieżące, kostka o m², elektryka
  pozwala dołączyć rzut, fotowoltaika o roczne zużycie prądu z rachunku, pompa ciepła o obecne źródło
  ciepła i rodzaj grzejników. **168 pól w zasiewie, każda z 49 podkategorii ma własny zestaw pytań.**
- **[G]** Wybór kategorii jest szybki: wyszukiwarka po nazwie i po słowach, którymi
  klient naprawdę szuka („prąd”, „hydraulik”, „kafelki”, „czyste powietrze”, „ikea”), skróty do
  najczęstszych prac oraz działy zwijane do nagłówków z licznikiem.
- **[G]** Zapis szkicu i publikacja osobno.
- **[G]** Opcja „Nie znam wymiarów — potrzebuję pomiaru”.
- **[G]** Dokładny adres trzymany osobno i niewidoczny na listach — odsłania się oferentowi po akceptacji.
- **[G]** Opcja „Chcę też otrzymać wyceny materiałów” z listą materiałów; zapytanie startuje równolegle, można je też włączyć później.

## 5. Obszar działania i powiadomienia
- **[G]** Wykonawca i hurtownia ustawiają miejscowość i własny promień (np. „Rybnik + 109 km”), dowolna wartość 1–500 km.
- **[G]** Promień liczony w linii prostej (haversine).
- **[G]** Zlecenia są wystawione na platformie i widoczne dla każdego zarejestrowanego konta danej roli. Kategorie i promień ustawiają domyślną zakładkę „dopasowane do mnie” i decydują o powiadomieniach — nie ograniczają dostępu.
- **[G]** Zakładka „wszystkie zlecenia” z filtrami po kategorii, miejscowości i odległości; przy każdym zleceniu widać dystans i oznaczenie, czy mieści się w obszarze i branży.
- **[G]** Powiadomienia w panelu: nowe pasujące zlecenie, nowe zapytanie materiałowe, zaproszenie, nowa oferta, akceptacja, odrzucenie z powodem, nowa opinia.
- **[G]** Filtry na liście wszystkich zleceń działają niezależnie od ustawień alertów.
- **[C]** Podgląd obszaru: link do mapy z zaznaczonym punktem. Mapa osadzona z narysowanym okręgiem — przy wdrożeniu usługi map.
- **[P]** E-mail i powiadomienia push — wyceniane osobno (patrz `02-wdrozenie-i-koszty.md`).

## 6. Profile wykonawców i zaproszenia
- **[G]** Profil: nazwa, typ wykonawcy, opis, specjalizacje, miejscowość, zasięg, galeria realizacji, średnia ocen, liczba opinii, komentarze.
- **[G]** Dołączanie wybranych realizacji z galerii do konkretnej oferty oraz wgrywanie nowych zdjęć do oferty.
- **[G]** Wyszukiwanie po nazwie, miejscowości, rodzaju usługi i typie wykonawcy.
- **[G]** „Zaproś do wyceny” ze wskazaniem własnego ogłoszenia; zaproszenie działa równolegle z otwartym ogłoszeniem.
- **[G]** Nazwa firmy jawna w katalogu; telefon i e-mail po akceptacji; przy ofertach złożonych samodzielnie dane oferenta ukryte do akceptacji.

## 7. Wycena wykonawcy
- **[G]** Trzy warianty: robocizna z materiałami wykonawcy, sama robocizna, oba naraz z osobną ceną i zakresem.
- **[G]** Cena brutto lub widełki, termin, ważność, zakres, koszty dodatkowe (rusztowanie, transport, wywóz gruzu), oznaczenie „orientacyjna”/„końcowa”.
- **[G]** Rozpiska: rodzaj i nazwa produktu, parametry, ilość, jednostka, zapas %, stawka, założenia; automatyczne wyliczenie ilości do zakupu i wartości pozycji.
- **[G]** Przykład ze specyfikacji działa: 180 m² − 20 m² = 160 m² robót; 160 m² + 5% = 168 m² do zakupu; 160 × 90 zł = 14 400 zł.
- **[G]** Pozycje „Do ustalenia po pomiarze” oraz ilości bez cen, gdy materiały kupuje klient.

## 8. Wycena hurtowni
- **[G]** Hurtownia sama znajduje zapytanie i składa ofertę: produkty, parametry, ilości, ceny jednostkowe i łączne, dostępność, zamienniki, koszt i termin dostawy, ważność.
- **[G]** Wyceny hurtowni i wykonawców spływają równolegle i niezależnie.
- **[G]** Wycena orientacyjna na podstawie zdjęć i wymiarów, gdy klient nie dołączył listy.
- **[G]** Uzupełnienie listy po pomiarze przez nową wersję wyceny.

## 9. Porównanie, wybór i kontakt
- **[G]** Tabela porównawcza: cena i warianty, typ oferenta, rodzaj wyceny, termin, ważność, dostawa, dostępność, sumy robocizny i materiałów z rozpiski, koszty dodatkowe, opinie, realizacje, decyzja.
- **[G]** Szczegółowa rozpiska otwierana w widoku oferty.
- **[G]** Osobna akceptacja oferty wykonawcy i oferty hurtowni — niezależne statusy.
- **[G]** Po akceptacji obie strony dostają dane kontaktowe, oferent dostaje powiadomienie o wyborze.
- **[G]** Odrzucenie z listy powodów ze specyfikacji, pojedynczo i hurtem; każdy oferent widzi decyzję i powód własnej oferty.
- **[G]** Zaktualizowana wersja po pomiarze — poprzednia trafia do historii, numer oferty zachowany z sufiksem wersji.
- **[G]** Wycofanie zlecenia przez klienta, z nieobowiązkowym powodem i przywróceniem jednym kliknięciem.
  Zlecenie znika z tablicy, wykonawcy czekający na decyzję dostają powiadomienie, a kto zdążył złożyć
  wycenę, widzi zlecenie dalej z adnotacją i nie wyceni go drugi raz. Zlecenia z już wybranym wykonawcą
  nie wycofuje się jednym kliknięciem.
- **[G]** Wycofanie własnej wyceny przez wykonawcę i hurtownię, z nieobowiązkowym powodem. Klient dostaje
  powiadomienie i widzi powód przy ofercie; wycofanej wyceny nie da się zaakceptować, a wystawca może
  później złożyć nową. Wyceny już wybranej nie wycofuje się jednym kliknięciem — tam odsyłamy do rozmowy.
- **[G]** Historia wycen z numerem, treścią, ceną, zakresem i warunkami.

## 10. Oceny i komentarze
- **[G]** Opinię może dodać tylko klient, który zaakceptował daną ofertę — jedną do każdej oferty; dotyczy wykonawców i hurtowni. Próba drugiej opinii i opinia od obcego konta kończą się odmową.
- **[G]** Średnia, liczba opinii i komentarze przy porównaniu ofert i na profilu; oznaczenie „Klient zaakceptował ofertę”.
- **[G]** Ukrywanie opinii przez moderację.
- **[G]** Zgłaszanie do moderacji działa od końca do końca: każde zalogowane konto zgłasza opinię
  (nie własną) albo zlecenie, z nieobowiązkowym opisem; powtórne zgłoszenie tego samego nie mnoży
  wpisów. Administrator widzi w panelu, czego dotyczy zgłoszenie i kto je złożył, i zamyka je jako
  załatwione albo odrzucone.
- **[P]** Przypomnienie o ocenie po zakończeniu prac — wymaga kanału e-mail/push.

## 11. Główne ekrany
- **[G]** Strona główna z dodawaniem zlecenia, wyszukiwarką wykonawców i rejestracją wg roli.
- **[G]** Panel klienta: ogłoszenia, oferty, porównanie, decyzje, historia.
- **[G]** Panel wykonawcy: zlecenia, zaproszenia, oferty, profil, galeria.
- **[G]** Panel hurtowni: zapytania, wyceny, ustawienia dostaw.
- **[G]** Katalog wykonawców z filtrami i zapraszaniem.
- **[G]** Ustawienia powiadomień i obszaru.
- **[G]** Panel administratora: kategorie, konta, moderacja.
- **[G]** Widoki działają na komputerze i telefonie; listy pokazują skrót, szczegóły w widoku ogłoszenia lub oferty.

## Odporność i bezpieczeństwo (poza specyfikacją)

Sprawdzone osobnym zestawem prób, nie tylko przeczytane w kodzie:

- **[G]** Treść pisana przez użytkowników nigdy nie trafia do HTML jako kod — `<img onerror=…>`
  i `<script>` w tytule, opisie i mieście wychodzą zescapowane na każdej stronie, która je pokazuje.
- **[G]** Żadnych skryptów w atrybutach: zachowania interfejsu siedzą w `public/js/ui.js`, dzięki czemu
  polityka CSP nie musi dopuszczać `unsafe-inline` dla skryptów. Do tego `X-Frame-Options: DENY`,
  `X-Content-Type-Options: nosniff`, `Referrer-Policy: same-origin`.
- **[G]** Limity długości tekstów z formularzy (`src/lib/text.js`): nic nie jest odrzucane, teksty są
  przycinane. Bez tego jedno słowo na 200 000 znaków rozpychało panel klienta na 2,5 mln pikseli w bok.
  Dodatkowo `overflow-wrap: anywhere` — wklejony długi link też nie zepsuje listy.
- **[G]** Ograniczenie prób logowania (`src/lib/throttle.js`): pięć pomyłek przechodzi bez zmian,
  seria zostaje wstrzymana na minutę. Licznik jest per e-mail i adres, trzymany w pamięci procesu —
  przy kilku instancjach trzeba go przenieść do wspólnego magazynu.
- **[G]** Macierz uprawnień przebadana rolami krzyżowo: klient → panel wykonawcy, wykonawca → panel
  administratora, niezalogowany → każdy panel. Wszystko 403 albo przekierowanie na logowanie.
- **[G]** Ciasteczko sesji: `HttpOnly`, `SameSite=Lax`, `Path=/`. Zapytania do bazy idą przez wiązane
  parametry, więc `' OR 1=1 --` w wyszukiwarce jest zwykłym tekstem do szukania.
- **[C]** Do zrobienia przy wdrożeniu: `Secure` na ciasteczku (wymaga HTTPS), nagłówek HSTS,
  wspólny licznik prób logowania przy wielu instancjach, odzyskiwanie hasła.

## 12. Hosting i przekazanie
- **[C]** Opisane w `02-wdrozenie-i-koszty.md` i `03-bezpieczenstwo-i-dane.md`; uruchomienie środowiska testowego i produkcyjnego to Etap 3.
- **[G]** Miejsce na regulamin i politykę prywatności w serwisie (szkielety do uzupełnienia treścią prawną).

## Poza specyfikacją — ułatwienia dodane przy okazji

Rzeczy, o które nie prosiłeś wprost, ale które wychodzą z problemu opisanego w punkcie 4
(„klient nie wie, co podać"):

- **[G]** Podpowiedzi zależne od kategorii: co zmierzyć, jakie zdjęcia zrobić, o co zapytają wykonawcy,
  na co uważać przy ofertach. 378 wpisów w bazie, edytowalnych z panelu administratora,
  z dziedziczeniem po kategorii nadrzędnej.
- **[G]** Odmiana liczebników po polsku w całym interfejsie — „1 zdjęcie”, „2 zdjęcia”, „5 zdjęć”,
  nigdy „1 zdjęć”. Zero wycen jest powiedziane słowami („Czeka na wyceny — wykonawcy już je widzą”),
  zamiast świecić zerem jak błąd. Zlecenie w miejscowości wykonawcy opisujemy jako „na miejscu”,
  nie „0 km od Ciebie”.
- **[G]** Wykonawca jednym kliknięciem chowa z tablicy zlecenia, które już wycenił („Ukryj te, które
  już wyceniłem”) — po kilku tygodniach to połowa listy.
- **[G]** „Nie interesuje mnie”: wykonawca (i tak samo hurtownia) chowa pojedyncze zlecenie z własnej
  listy. Filtr jest czysto osobisty — ogłoszenie nie zmienia stanu, klient i inni wykonawcy widzą je
  bez zmian i nikt nie dostaje sygnału o ukryciu. Schowane zlecenia mają własny widok „Ukryte przeze
  mnie (N)” i wracają jednym kliknięciem; otwarte z linku pokazują adnotację.
- **[G]** Wzór opisu dla kategorii, wstawiany do formularza jednym kliknięciem.
- **[G]** Miernik kompletności ogłoszenia z informacją, czego brakuje.
- **[G]** Wyliczenia pomocnicze w formularzu: powierzchnia robót, zapas materiału, liczba przęseł.
- **[G]** Podgląd zasięgu przed publikacją: ilu wykonawców i hurtowni dostanie powiadomienie.
- **[G]** Oznaczenie najtańszej oferty w obrębie wariantu i różnica procentowa w porównaniu.
- **[G]** Wydruk oferty do PDF przez okno drukowania przeglądarki (pełny eksport PDF pozostaje
  w pozycjach do odrębnej wyceny).
- **[G]** Scenariusz pokazowy (`npm run demo`) — gotowe zlecenie z dwiema wycenami prac i wyceną
  materiałów, do pokazania platformy bez ręcznego klikania.

## 13–14. Etapy i warunki odbioru
- **[G]** Wszystkie siedem scenariuszy odbioru przechodzi w testach automatycznych (`npm test`, 68/68).
