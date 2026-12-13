'use strict';

/**
 * Pełny katalog prac budowlanych: od wykopu i fundamentów, przez stan surowy,
 * dachy, elewacje i wykończenia, po wszystkie instalacje (elektryka, woda,
 * ogrzewanie, gaz, wentylacja, klimatyzacja, fotowoltaika, teletechnika),
 * zagospodarowanie terenu, drobne usługi i dokumentację.
 *
 * Instalacje są rozbite na osobne działy zamiast jednego worka — wykonawca
 * od fotowoltaiki, hydraulik i elektryk to trzy różne zawody i klient
 * szuka ich osobno.
 *
 * Pola formularza składamy z gotowych paczek (FIELD PACKS), żeby przy stu
 * kategoriach nie pisać stu razy tego samego. Każde pole jest nieobowiązkowe
 * poza oznaczonymi — i tak nic nie blokuje wystawienia zlecenia.
 */

// ---------- Paczki pól ----------
// [etykieta, nazwa, typ, jednostka, opcje, podpowiedź, wymagane]
const area = (label = 'Powierzchnia', hint = 'Jeśli znasz — w metrach kwadratowych') =>
  [label, 'powierzchnia', 'number', 'm²', null, hint, 0];
const length = (label = 'Długość', hint = 'W metrach bieżących') =>
  [label, 'dlugosc', 'number', 'mb', null, hint, 0];
const count = (label, name, unit = 'szt.', hint = null) => [label, name, 'number', unit, null, hint, 0];
const power = (label = 'Moc', hint = 'Jeśli wiesz, jakiej mocy potrzebujesz') =>
  [label, 'moc', 'number', 'kW', null, hint, 0];
const choice = (label, name, options, hint = null) => [label, name, 'select', null, options, hint, 0];
const text = (label, name, hint = null, required = 0) => [label, name, 'textarea', null, null, hint, required];
const file = (label, name, hint) => [label, name, 'file', null, null, hint, 0];

const BUILDING = choice('Rodzaj budynku', 'budynek',
  'Dom jednorodzinny|Mieszkanie w bloku|Kamienica|Budynek gospodarczy|Lokal usługowy|Hala lub magazyn|Inny');
const BUILD_YEAR = count('Rok budowy', 'rok_budowy', null, 'Wpływa na stan instalacji i podłoża');
const STAGE = choice('Etap prac', 'etap',
  'Budynek w budowie (stan surowy)|Budynek wykończony, w użytku|Pustostan do remontu|Nie wiem');
const SCOPE_INST = choice('Zakres', 'zakres_prac',
  'Nowa instalacja|Wymiana istniejącej|Rozbudowa|Naprawa lub awaria|Przegląd i serwis');
const FLOOR = choice('Piętro i dostęp', 'pietro',
  'Parter|Piętro, jest winda|Piętro, bez windy|Poddasze|Nie dotyczy');
const PROJECT = choice('Czy jest projekt', 'projekt', 'Tak, gotowy|W przygotowaniu|Nie ma|Nie wiem, czy potrzebny');
const URGENCY = choice('Pilność', 'pilnosc', 'Awaria — dziś lub jutro|W tym tygodniu|W tym miesiącu|Termin dowolny');

/**
 * Drzewo prac: siedem działów ze specyfikacji i tylko te podkategorie, które
 * realnie zmieniają formularz albo sposób szukania wykonawcy.
 *
 * Zasada: lepiej mniej kategorii niż bałagan. Każda nietypowa praca mieści się
 * w najbliższym dziale, a o szczegółach i tak decyduje opis klienta — dlatego
 * nie dzielimy katalogu na setki wariantów jednej roboty.
 *
 * Format: [nazwa, slug, [podkategorie: [nazwa, slug, pola?]]]
 */
const WORK_TREE = [
  ['Budowa od podstaw', 'budowa-od-podstaw', [
    ['Roboty ziemne i wykopy', 'roboty-ziemne', [
      area('Powierzchnia działki'), count('Głębokość wykopu', 'glebokosc', 'm'),
      choice('Rodzaj gruntu', 'grunt', 'Piaszczysty|Gliniasty|Kamienisty|Nasypowy|Nie wiem'),
      choice('Wywóz ziemi', 'wywoz', 'Tak, w cenie|Nie, zostaje na działce|Do ustalenia'),
    ]],
    ['Fundamenty', 'fundamenty', [
      area('Powierzchnia zabudowy', 'Obrys budynku w metrach kwadratowych'),
      choice('Rodzaj fundamentu', 'rodzaj', 'Ławy fundamentowe|Płyta fundamentowa|Stopy|Do ustalenia'),
      PROJECT,
    ]],
    ['Murowanie i stropy', 'murowanie', [
      area('Powierzchnia ścian'),
      choice('Materiał', 'material', 'Pustak ceramiczny|Beton komórkowy|Silikat|Keramzyt|Pustak betonowy|Do ustalenia'),
      count('Liczba kondygnacji', 'kondygnacje'), PROJECT,
    ]],
    ['Stan surowy', 'stan-surowy', [
      area('Powierzchnia użytkowa'), count('Liczba kondygnacji', 'kondygnacje'), PROJECT,
      choice('Zakres', 'zakres_surowy', 'Stan surowy otwarty|Stan surowy zamknięty|Pod klucz|Do ustalenia'),
      choice('Technologia', 'technologia', 'Murowana|Szkieletowa|Modułowa|Do ustalenia'),
    ]],
    ['Wyburzenia i rozbiórki', 'wyburzenia', [
      text('Co ma zostać rozebrane', 'co_rozbiorka', 'Np. stodoła 8×12 m, komin, ściana działowa'),
      choice('Czy ściana nośna', 'sciana_nosna', 'Nie dotyczy|Nie|Tak|Nie wiem — potrzebna opinia'),
      choice('Wywóz gruzu', 'wywoz_gruzu', 'Tak, w cenie|Nie|Do ustalenia'),
    ]],
    ['Izolacje przeciwwilgociowe', 'hydroizolacje', [
      area('Powierzchnia do izolacji'),
      choice('Gdzie', 'gdzie_izolacja', 'Fundamenty|Piwnica od wewnątrz|Taras lub balkon|Dach płaski|Łazienka'),
      choice('Czy jest zawilgocenie', 'zawilgocenie', 'Tak, widoczne|Tak, podejrzewam|Nie'),
    ]],
  ]],

  ['Dachy', 'dachy', [
    ['Więźba dachowa', 'wiezba-dachowa', [
      area('Powierzchnia połaci'),
      choice('Rodzaj dachu', 'rodzaj_dachu', 'Dwuspadowy|Czterospadowy|Kopertowy|Płaski|Wielospadowy'), PROJECT,
    ]],
    ['Pokrycie dachu', 'pokrycie-dachu', [
      area('Powierzchnia połaci'), count('Kąt nachylenia', 'kat', '°'),
      choice('Rodzaj pokrycia', 'rodzaj_pokrycia', 'Dachówka ceramiczna|Dachówka betonowa|Blachodachówka|Blacha na rąbek|Papa|Gont|Do ustalenia'),
      count('Liczba okien dachowych', 'okna_dachowe'),
    ]],
    ['Dachy płaskie i papa', 'dachy-plaskie', [
      area('Powierzchnia dachu'),
      choice('Rodzaj pokrycia', 'rodzaj_plaski', 'Papa termozgrzewalna|Membrana EPDM|Membrana PVC|Płynna papa|Do ustalenia'),
      choice('Czy jest przeciek', 'przeciek', 'Tak|Nie|Czasami przy ulewie'),
    ]],
    ['Rynny i obróbki blacharskie', 'rynny', [
      length('Długość rynien'), count('Liczba rur spustowych', 'rury_spustowe'),
      choice('Materiał', 'material_rynny', 'PCV|Stal powlekana|Ocynk|Miedź|Tytan-cynk|Do ustalenia'),
    ]],
    ['Ocieplenie dachu i poddasza', 'ocieplenie-dachu', [
      area('Powierzchnia do ocieplenia'), count('Grubość izolacji', 'grubosc', 'cm'),
      choice('Materiał', 'material_ocieplenie', 'Wełna mineralna|Pianka PUR|Celuloza|Styropian|Do ustalenia'),
      choice('Czy z zabudową skosów', 'zabudowa_skosow', 'Tak|Nie|Do ustalenia'),
    ]],
    ['Remont i naprawa dachu', 'remont-dachu', [
      text('Co jest nie tak', 'opis_usterki_dach', 'Np. przecieka przy kominie, zerwane dachówki po wichurze'),
      area('Powierzchnia dachu'), URGENCY,
    ]],
  ]],

  ['Elewacje i ocieplenia', 'elewacje-i-ocieplenia', [
    ['Ocieplenie ścian', 'izolacja-ocieplenie', [
      ['Powierzchnia ścian', 'powierzchnia_scian', 'number', 'm²', null, 'Łączna powierzchnia ścian do ocieplenia', 1],
      ['Powierzchnia otworów', 'powierzchnia_otworow', 'number', 'm²', null, 'Okna i drzwi — zostaną odjęte od powierzchni robót', 0],
      count('Liczba kondygnacji', 'kondygnacje', null, 'Wpływa na rusztowanie'),
      count('Grubość izolacji', 'grubosc', 'cm'),
      choice('Rodzaj izolacji', 'rodzaj_izolacji', 'Styropian|Styropian grafitowy|Wełna mineralna|Do ustalenia'),
    ]],
    ['Tynki elewacyjne', 'tynkowanie-elewacji', [
      area('Powierzchnia elewacji'), count('Liczba kondygnacji', 'kondygnacje'),
      choice('Rodzaj tynku', 'rodzaj_tynku', 'Silikonowy|Silikatowy|Akrylowy|Mineralny|Mozaikowy|Do ustalenia'),
    ]],
    ['Malowanie elewacji', 'malowanie-elewacji', [
      area('Powierzchnia elewacji'), count('Liczba kondygnacji', 'kondygnacje'),
      choice('Stan elewacji', 'stan_elewacji', 'Dobry, tylko odświeżenie|Łuszcząca się farba|Pęknięcia|Zagrzybienie'),
    ]],
    ['Okładziny elewacyjne', 'okladziny-elewacyjne', [
      area('Powierzchnia do obłożenia'),
      choice('Okładzina', 'okladzina', 'Klinkier|Kamień|Płyty włóknocementowe|Drewno|Blacha|Do ustalenia'),
    ]],
    ['Renowacja i czyszczenie elewacji', 'renowacja-elewacji', [
      area('Powierzchnia elewacji'),
      choice('Zakres', 'zakres_renowacja', 'Mycie ciśnieniowe|Usuwanie graffiti|Uzupełnianie ubytków|Renowacja zabytkowa'),
    ]],
  ]],

  ['Remonty i wykończenia', 'remonty-i-wykonczenia', [
    ['Remont pod klucz', 'wykonczenie-pod-klucz', [
      area('Powierzchnia lokalu'), count('Liczba pomieszczeń', 'pomieszczenia'), BUILDING, FLOOR,
      choice('Zakres', 'zakres_remont', 'Odświeżenie|Remont z wymianą instalacji|Remont generalny ze zmianą układu'),
    ]],
    ['Gładzie i tynki wewnętrzne', 'gladzie', [
      area('Powierzchnia ścian i sufitów'), count('Liczba pomieszczeń', 'pomieszczenia'),
      choice('Rodzaj', 'rodzaj_gladzi', 'Gładź gipsowa|Tynk gipsowy maszynowy|Tynk cementowo-wapienny|Do ustalenia'),
    ]],
    ['Malowanie wnętrz', 'malowanie-wnetrz', [
      area('Powierzchnia ścian i sufitów'), count('Liczba pomieszczeń', 'pomieszczenia'),
      choice('Przygotowanie podłoża', 'przygotowanie', 'Gotowe do malowania|Gładzie|Gruntowanie|Usuwanie starej farby'),
    ]],
    ['Płytki', 'plytki', [
      area('Powierzchnia płytek'), count('Liczba pomieszczeń', 'pomieszczenia'),
      choice('Format płytek', 'format_plytek', 'Małe do 30 cm|Standard 60×60|Wielki format|Mozaika|Do ustalenia'),
      choice('Czy trzeba skuć stare', 'skuwanie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Podłogi', 'podlogi', [
      area('Powierzchnia podłogi'),
      choice('Rodzaj podłogi', 'rodzaj', 'Panele|Deska warstwowa|Parkiet|Winyl|Wykładzina|Cyklinowanie starej|Do ustalenia'),
      choice('Czy potrzebne wyrównanie', 'wyrownanie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Wylewki i posadzki', 'wylewki', [
      area('Powierzchnia wylewki'), count('Grubość wylewki', 'grubosc_wylewki', 'cm'),
      choice('Rodzaj', 'rodzaj_wylewki', 'Cementowa|Anhydrytowa|Samopoziomująca|Jastrych|Do ustalenia'),
      choice('Czy pod ogrzewanie podłogowe', 'pod_ogrzewanie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Zabudowa g-k i sufity', 'zabudowa-gk', [
      area('Powierzchnia zabudowy'),
      choice('Co powstaje', 'co_gk', 'Ścianki działowe|Sufit podwieszany|Zabudowa skosów|Obudowa rur|Wnęki i półki'),
    ]],
    ['Łazienki', 'lazienki', [
      ['Powierzchnia łazienki', 'powierzchnia', 'number', 'm²', null, null, 1],
      area('Powierzchnia płytek'),
      choice('Zakres', 'zakres_prac', 'Remont kompleksowy|Tylko płytki|Tylko instalacje|Wymiana armatury'),
      choice('Przenoszenie instalacji', 'instalacje', 'Tak|Nie|Nie wiem'),
    ]],
    ['Okna, drzwi i bramy', 'okna-drzwi-bramy', [
      count('Liczba sztuk', 'liczba_sztuk'),
      text('Wymiary', 'wymiary_stolarki', 'Np. okna 150×150 cm — 3 szt., drzwi 90×200 cm — 1 szt.'),
      choice('Co montujemy', 'co_stolarka', 'Okna|Drzwi zewnętrzne|Drzwi wewnętrzne|Brama garażowa|Rolety|Kilka naraz'),
      choice('Kto kupuje stolarkę', 'kto_stolarka', 'Wykonawca|Ja sam|Do ustalenia'),
      choice('Zakres', 'zakres_stolarka', 'Wymiana w istniejących otworach|Montaż w nowym budynku|Poszerzenie otworów'),
    ]],
  ]],

  ['Instalacje i przyłącza', 'instalacje-i-przylacza', [
    ['Elektryka', 'elektryka', [
      area('Powierzchnia lokalu'),
      count('Liczba punktów elektrycznych', 'punkty', 'szt.', 'Gniazdka, włączniki, oświetlenie'),
      file('Rzut z planowanymi punktami', 'rzut', 'Możesz dołączyć rzut, szkic albo zdjęcie planu'),
      choice('Zakres', 'zakres_prac', 'Nowa instalacja|Wymiana instalacji|Rozbudowa|Rozdzielnica|Pomiary i protokół'),
      BUILD_YEAR,
    ]],
    ['Wod-kan i hydraulika', 'wod-kan', [
      count('Liczba punktów wodnych', 'punkty_wodne', 'szt.', 'Umywalki, WC, prysznic, pralka, zmywarka'),
      area('Powierzchnia lokalu'), SCOPE_INST,
      choice('Rodzaj rur teraz', 'rury_teraz', 'Stalowe ocynkowane|Miedziane|PP|PEX|Nowy budynek|Nie wiem'),
    ]],
    ['Ogrzewanie, kotły i podłogówka', 'ogrzewanie-co', [
      area('Powierzchnia ogrzewana'), count('Liczba grzejników', 'grzejniki'),
      choice('Źródło ciepła', 'zrodlo_ciepla', 'Kocioł gazowy|Kocioł na pellet|Kocioł węglowy|Elektryczne|Kominek|Do ustalenia'),
      choice('Rodzaj ogrzewania', 'rodzaj_ogrzewania', 'Grzejniki|Podłogówka|Jedno i drugie|Do ustalenia'),
      SCOPE_INST,
    ]],
    ['Pompy ciepła', 'pompy-ciepla', [
      area('Powierzchnia ogrzewana'), power('Moc pompy'),
      choice('Rodzaj', 'rodzaj_pompy', 'Powietrze-woda|Gruntowa|Powietrze-powietrze|Do ustalenia'),
      choice('Co jest teraz', 'obecne_zrodlo', 'Kocioł węglowy|Kocioł gazowy|Ogrzewanie elektryczne|Nowy budynek|Inne'),
      choice('Rodzaj grzejników', 'grzejniki_pompa', 'Podłogówka|Grzejniki|Jedno i drugie|Nie wiem'),
    ]],
    ['Fotowoltaika', 'fotowoltaika', [
      power('Planowana moc instalacji'),
      count('Roczne zużycie prądu', 'zuzycie_pradu', 'kWh', 'Znajdziesz je na rachunku'),
      choice('Gdzie montaż', 'gdzie_pv', 'Dach skośny|Dach płaski|Grunt|Jeszcze nie wiem'),
      choice('Rodzaj pokrycia dachu', 'pokrycie_pv', 'Blachodachówka|Dachówka|Papa|Blacha trapezowa|Nie dotyczy'),
      choice('Czy z magazynem energii', 'magazyn_pv', 'Tak|Nie|Poproszę o wycenę obu wariantów'),
    ]],
    ['Instalacja gazowa', 'gaz', [
      count('Liczba punktów gazowych', 'punkty_gazowe'),
      choice('Zakres', 'zakres_gaz', 'Nowa instalacja|Przeróbka|Przyłącze|Próba szczelności|Usunięcie awarii'),
      choice('Czy jest projekt', 'projekt_gaz', 'Tak|Nie|Nie wiem, czy potrzebny'),
    ]],
    ['Wentylacja i klimatyzacja', 'wentylacja-klimatyzacja', [
      count('Liczba pomieszczeń', 'pomieszczenia'), area('Powierzchnia lokalu'),
      choice('Co montujemy', 'co_wentylacja', 'Klimatyzacja|Rekuperacja|Wentylacja mechaniczna|Serwis i czyszczenie'),
      count('Odległość jednostki zewnętrznej', 'odleglosc_jedn', 'm', 'Przy klimatyzacji liczy się każdy metr'),
      choice('Etap', 'etap_wentylacja', 'Stan surowy|Remont|Budynek wykończony'),
    ]],
    ['Teletechnika: internet, alarm, monitoring', 'teletechnika', [
      area('Powierzchnia obiektu'),
      choice('Co montujemy', 'co_teletechnika', 'Sieć LAN i Wi-Fi|Alarm|Monitoring|Domofon|Smart home|Kilka naraz'),
      count('Liczba punktów', 'punkty_tele', 'szt.', 'Gniazd, kamer, czujek'),
      choice('Stan ścian', 'stan_scian_tele', 'Surowe — można ciągnąć kable|Wykończone|Remont'),
    ]],
    ['Przyłącza, szamba i studnie', 'przylacza', [
      choice('Czego dotyczy', 'co_przylacze', 'Przyłącze energetyczne|Przyłącze wody|Przyłącze kanalizacji|Przyłącze gazu|Szambo lub oczyszczalnia|Studnia'),
      count('Odległość do sieci', 'odleglosc_siec', 'm'),
      choice('Etap', 'etap_przylacza', 'Mam warunki techniczne|Składam wniosek|Dopiero planuję|Nie wiem'),
    ]],
    ['Awarie i usuwanie usterek', 'awarie', [
      text('Co się dzieje', 'opis_awarii', 'Np. cieknie pod zlewem, wybija bezpiecznik, zatkany odpływ'),
      choice('Czego dotyczy', 'czego_awaria', 'Hydraulika|Elektryka|Ogrzewanie|Gaz|Nie wiem'),
      URGENCY,
    ]],
  ]],

  ['Prace wokół domu', 'prace-wokol-domu', [
    ['Kostka brukowa i podjazdy', 'bruk-kostka', [
      ['Powierzchnia', 'powierzchnia', 'number', 'm²', null, 'Powierzchnia do ułożenia', 1],
      choice('Rodzaj kostki', 'rodzaj_kostki', 'Betonowa|Granitowa|Klinkierowa|Płyty tarasowe|Do ustalenia'),
      choice('Obciążenie', 'obciazenie', 'Ruch pieszy|Samochód osobowy|Samochód ciężarowy'),
      choice('Czy potrzebne odwodnienie', 'odwodnienie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Tarasy', 'tarasy', [
      area('Powierzchnia tarasu'),
      choice('Rodzaj', 'rodzaj_tarasu', 'Deska kompozytowa|Drewno|Płytki mrozoodporne|Beton|Do ustalenia'),
      choice('Podłoże', 'podloze_taras', 'Beton|Grunt|Stare legary|Dach lub strop'),
    ]],
    ['Ogrodzenia i bramy wjazdowe', 'ogrodzenia', [
      ['Długość ogrodzenia', 'dlugosc', 'number', 'mb', null, 'Długość w metrach bieżących', 1],
      count('Wysokość', 'wysokosc', 'm'),
      choice('Rodzaj ogrodzenia', 'rodzaj', 'Panelowe|Siatka|Murowane|Drewniane|Metalowe kute|Gabiony|Do ustalenia'),
      count('Liczba bram i furtek', 'bramy'),
      choice('Automatyka do bramy', 'automatyka', 'Tak|Nie|Do ustalenia'),
    ]],
    ['Altany, wiaty i zadaszenia', 'altany', [
      area('Powierzchnia zadaszenia'),
      choice('Co ma powstać', 'co_altana', 'Altana|Wiata samochodowa|Pergola|Zadaszenie tarasu|Domek narzędziowy|Garaż blaszany'),
    ]],
    ['Ogród, trawniki i nawadnianie', 'ogrody', [
      area('Powierzchnia terenu'),
      choice('Zakres', 'zakres_ogrod', 'Trawnik z siewu|Trawnik z rolki|Nasadzenia|Nawadnianie|Projekt i wykonanie|Pielęgnacja'),
    ]],
    ['Odwodnienia i mury oporowe', 'odwodnienia', [
      length('Długość drenażu lub muru'), area('Powierzchnia do odwodnienia'),
      choice('Problem', 'problem_woda', 'Woda w piwnicy|Stojąca woda na działce|Woda z dachu|Skarpa do umocnienia|Zapobiegawczo'),
    ]],
    ['Wycinka drzew i karczowanie', 'wycinka-drzew', [
      count('Liczba drzew', 'liczba_drzew'),
      choice('Trudność', 'trudnosc_wycinki', 'Wolna przestrzeń|Blisko budynku|Blisko linii energetycznej|Nie wiem'),
      choice('Czy jest zgoda', 'zgoda_wycinka', 'Tak|Nie|Nie wiem, czy potrzebna'),
    ]],
  ]],

  ['Drobne prace', 'drobne-prace', [
    ['Montaż mebli i AGD', 'montaz-mebli', [
      text('Co trzeba zmontować lub podłączyć', 'co_montaz', 'Np. szafa 2 m, 3 półki, zmywarka do zabudowy', 1),
      count('Liczba elementów', 'liczba'),
    ]],
    ['Wieszanie i drobny montaż', 'wieszanie', [
      text('Co powiesić', 'co_wieszanie', 'Np. telewizor 55", karnisze w 3 oknach, lustro, półki'),
      choice('Rodzaj ściany', 'rodzaj_sciany', 'Beton|Cegła|Karton-gips|Nie wiem'),
    ]],
    ['Drobne naprawy hydrauliczne', 'drobne-hydrauliczne', [
      text('Opis usterki', 'opis_usterki', 'Co dokładnie jest do naprawienia', 1), URGENCY,
    ]],
    ['Drobne naprawy elektryczne', 'drobne-elektryczne', [
      text('Opis usterki', 'opis_usterki', 'Co dokładnie jest do naprawienia', 1), URGENCY,
    ]],
    ['Drobne naprawy i poprawki', 'drobne-naprawy', [
      text('Opis usterki', 'opis_usterki', 'Co dokładnie jest do naprawienia', 1),
      choice('Czego dotyczy', 'czego_naprawa', 'Malowanie i ściany|Drzwi i okna|Meble|Podłoga|Co innego'),
      URGENCY,
    ]],
    ['Sprzątanie i wywóz gruzu', 'sprzatanie', [
      area('Powierzchnia do sprzątania'),
      choice('Zakres', 'zakres_sprzatanie', 'Sprzątanie po remoncie|Sprzątanie po budowie|Wywóz gruzu|Mycie okien|Wszystko razem'),
      count('Szacowana ilość gruzu', 'ilosc_gruzu', 'm³', 'Albo liczba worków big-bag'),
    ]],
  ]],
];

/**
 * Katalog materiałowy dla hurtowni — osiem działów bez dalszego dzielenia.
 * Hurtownia zaznacza, czym handluje; szczegóły i tak są w zapytaniu klienta.
 */
const MATERIAL_TREE = [
  ['Materiały murowe i konstrukcyjne', 'mat-murowe'],
  ['Pokrycia dachowe i rynny', 'mat-dachowe'],
  ['Izolacje i chemia budowlana', 'mat-izolacje'],
  ['Wykończenie wnętrz', 'mat-wykonczenie'],
  ['Stolarka: okna, drzwi, bramy', 'mat-stolarka'],
  ['Instalacje sanitarne i grzewcze', 'mat-sanitarne'],
  ['Elektryka, fotowoltaika i teletechnika', 'mat-elektryka'],
  ['Kostka, bruk i ogrodzenia', 'mat-bruk'],
];

const DEFAULT_FIELDS = [
  ['Szacowany zakres', 'zakres_ogolny', 'textarea', null, null, 'Opisz zakres. Jeśli znasz wymiary — podaj je tutaj', 0],
  ['Powierzchnia lub ilość', 'ilosc_ogolna', 'number', null, null, 'Jeśli znasz — np. m², mb, szt.', 0],
];


/**
 * Słowa, którymi klient naprawdę szuka — rzadko trafia w nazwę z katalogu.
 *
 * To one zastępują rozbudowane drzewo: zamiast osobnej kategorii na ładowarkę
 * do auta, rekuperację czy wycinkę, wpisujemy te słowa do najbliższej kategorii.
 * Dzięki temu katalog zostaje krótki, a nietypowa robota i tak się znajduje.
 */
const KEYWORDS = {
  // --- Budowa od podstaw ---
  'budowa-od-podstaw': 'budowa domu stan surowy ekipa budowlana deweloperski',
  'roboty-ziemne': 'koparka wykop niwelacja wyrównanie terenu plantowanie',
  'fundamenty': 'ławy fundamentowe płyta fundamentowa wykop pod dom zbrojenie',
  'murowanie': 'murarz ściany pustak bloczki stawianie ścian strop teriva wieniec nadproża żelbet schody betonowe',
  'stan-surowy': 'budowa domu pod klucz sso stan surowy zamknięty dom szkieletowy modułowy konstrukcja stalowa wiata hala komin kominowy',
  'wyburzenia': 'rozbiórka wyburzenie skuwanie demontaż wyburzenie ściany otwarcie kuchni na salon gruz',
  'hydroizolacje': 'izolacja przeciwwilgociowa papa na fundament mokra piwnica zawilgocenie przeciwwodna',

  // --- Dachy ---
  'dachy': 'dekarz dach krycie dachu',
  'wiezba-dachowa': 'więźba krokwie konstrukcja dachu ciesielka cieśla',
  'pokrycie-dachu': 'dach dachówka blachodachówka krycie dachu dekarz blacha na rąbek gont',
  'dachy-plaskie': 'papa dach płaski membrana stropodach epdm garaż płaski',
  'rynny': 'rynny orynnowanie rury spustowe obróbki blacharskie blacharz parapety zewnętrzne',
  'ocieplenie-dachu': 'ocieplenie poddasza wełna na poddaszu piana pur adaptacja poddasza skosy zabudowa poddasza',
  'remont-dachu': 'przecieka dach naprawa dachu dekarz usterka mycie dachu impregnacja mech okno dachowe velux wyłaz odgromówka piorunochron',

  // --- Elewacje i ocieplenia ---
  'elewacje-i-ocieplenia': 'elewacja docieplenie termomodernizacja czyste powietrze',
  'izolacja-ocieplenie': 'ocieplenie styropian docieplenie termomodernizacja wełna elewacja czyste powietrze rusztowanie',
  'tynkowanie-elewacji': 'tynk elewacyjny silikonowy baranek elewacja struktura',
  'malowanie-elewacji': 'malowanie domu z zewnątrz odświeżenie elewacji farba elewacyjna',
  'okladziny-elewacyjne': 'klinkier kamień elewacyjny płyty elewacja wentylowana deska elewacyjna hpl',
  'renowacja-elewacji': 'mycie elewacji ciśnieniowe graffiti renowacja zabytek odgrzybianie',

  // --- Remonty i wykończenia ---
  'remonty-i-wykonczenia': 'remont wykończenie mieszkania wnętrza',
  'wykonczenie-pod-klucz': 'remont mieszkania pod klucz generalny wykończenie deweloperskiego adaptacja poddasza',
  'gladzie': 'gładzie tynki wygładzanie ścian szpachlowanie tynk maszynowy',
  'malowanie-wnetrz': 'malowanie ścian farba odświeżenie mieszkania tapety poprawki malarskie',
  'plytki': 'kafelki glazura terakota gres układanie płytek fuga wielki format',
  'podlogi': 'panele podłogowe deska winyl wykładzina podłoga parkiet cyklinowanie lakierowanie',
  'wylewki': 'wylewka jastrych posadzka miksokret anhydryt posadzka przemysłowa żywica mikrocement',
  'zabudowa-gk': 'karton gips regipsy ścianki działowe sufit podwieszany napinany zabudowa skosów',
  'lazienki': 'remont łazienki kafelki prysznic wanna łazienka pod klucz biały montaż kabina sedes umywalka kuchnia meble kuchenne zabudowa kuchni',
  'okna-drzwi-bramy': 'okna wymiana okien pcv stolarka drzwi wejściowe antywłamaniowe skrzydła ościeżnice brama garażowa segmentowa rolety żaluzje moskitiery parapety schody drewniane balustrada',

  // --- Instalacje i przyłącza ---
  'instalacje-i-przylacza': 'instalacje prąd woda ogrzewanie gaz hydraulik elektryk',
  'elektryka': 'prąd elektryk instalacja elektryczna kable gniazdka włączniki korki bezpieczniki rozdzielnica tablica oświetlenie led halogeny pomiary protokół sep wallbox ładowarka samochód elektryczny agregat ups',
  'wod-kan': 'hydraulik rury woda kanalizacja wymiana rur biały montaż umywalka sedes kran syfon przecieka zatkany odpływ udrażnianie pion',
  'ogrzewanie-co': 'kaloryfery grzejniki centralne ogrzewanie piec kocioł gazowy junkers pellet ekogroszek podłogówka ogrzewanie podłogowe rozdzielacz kominek koza wkład kominkowy',
  'pompy-ciepla': 'pompa ciepła powietrzna gruntowa czyste powietrze moje ciepło wymiana kopciucha dotacja',
  'fotowoltaika': 'panele fotowoltaiczne pv falownik mój prąd instalacja słoneczna magazyn energii bateria kolektory solary audyt termowizja',
  'gaz': 'gazownik instalacja gazowa butla przyłącze gazu kuchenka próba szczelności',
  'wentylacja-klimatyzacja': 'klima klimatyzator split chłodzenie rekuperacja rekuperator wentylacja mechaniczna kratki nawiewy czyszczenie kanałów odgrzybianie okap',
  'teletechnika': 'internet sieć lan wifi router skrętka alarm czujki monitoring kamery cctv domofon wideodomofon smart home inteligentny dom antena satelita dvb-t czujka dymu',
  'przylacza': 'przyłącze prąd na budowę licznik zakład energetyczny woda wodociąg kanalizacja gaz szambo zbiornik na ścieki oczyszczalnia przydomowa studnia odwiert pompa głębinowa hydrofor',
  'awarie': 'awaria cieknie przeciek zalanie nie ma prądu wybija korki zwarcie zatkany odpływ hydraulik na już elektryk na już pilne',

  // --- Prace wokół domu ---
  'prace-wokol-domu': 'ogród podwórko otoczenie domu działka',
  'bruk-kostka': 'kostka brukowa podjazd chodnik brukarz układanie kostki obrzeża krawężniki',
  'tarasy': 'taras deska kompozytowa taras z drewna taras betonowy płytki mrozoodporne balkon schody zewnętrzne',
  'ogrodzenia': 'płot ogrodzenie panele siatka przęsła brama wjazdowa przesuwna automatyka furtka gabiony',
  'altany': 'altana wiata carport zadaszenie pergola garaż blaszany domek narzędziowy',
  'ogrody': 'trawnik ogród nasadzenia zieleń ogrodnik zraszacze nawadnianie podlewanie basen oczko wodne staw',
  'odwodnienia': 'woda w piwnicy odwodnienie drenaż mokra piwnica mur oporowy skarpa palisada',
  'wycinka-drzew': 'wycinka drzewa karczowanie ścinanie drzew pielęgnacja frezowanie pni',

  // --- Drobne prace ---
  'drobne-prace': 'złota rączka fachowiec drobne usługi mąż na godziny',
  'montaz-mebli': 'składanie mebli ikea szafa montaż mebli podłączenie pralki zmywarki płyty indukcyjnej okapu agd',
  'wieszanie': 'powieszenie telewizora karnisze lustro półki wiercenie montaż drobiazgów',
  'drobne-hydrauliczne': 'cieknie kran syfon spłuczka drobna hydraulika wymiana baterii',
  'drobne-elektryczne': 'wymiana gniazdka lampy włącznika drobna elektryka żyrandol',
  'drobne-naprawy': 'złota rączka usterka naprawa fachowiec od wszystkiego regulacja okien drzwi poprawki malarskie',
  'sprzatanie': 'sprzątanie po remoncie mycie okien porządki gruz kontener big bag wywóz odpadów transport przeprowadzka',
};

module.exports = { WORK_TREE, MATERIAL_TREE, DEFAULT_FIELDS, KEYWORDS };
