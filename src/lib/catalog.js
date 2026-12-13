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

/** Drzewo prac: [nazwa, slug, [podkategorie: [nazwa, slug, pola?]]] */
const WORK_TREE = [
  ['Budowa od podstaw', 'budowa-od-podstaw', [
    ['Roboty ziemne i niwelacja', 'roboty-ziemne', [
      area('Powierzchnia działki'), count('Głębokość wykopu', 'glebokosc', 'm'),
      choice('Rodzaj gruntu', 'grunt', 'Piaszczysty|Gliniasty|Kamienisty|Nasypowy|Nie wiem'),
      choice('Wywóz ziemi', 'wywoz', 'Tak, w cenie|Nie, zostaje na działce|Do ustalenia'),
    ]],
    ['Wyburzenia i rozbiórki', 'wyburzenia', [
      text('Co ma zostać rozebrane', 'co_rozbiorka', 'Np. stodoła 8×12 m, komin, ściana działowa'),
      choice('Wywóz gruzu', 'wywoz_gruzu', 'Tak, w cenie|Nie|Do ustalenia'),
      choice('Czy jest pozwolenie', 'pozwolenie', 'Tak|Nie|Nie wiem, czy potrzebne'),
    ]],
    ['Fundamenty i płyta fundamentowa', 'fundamenty', [
      area('Powierzchnia zabudowy', 'Obrys budynku w metrach kwadratowych'),
      choice('Rodzaj fundamentu', 'rodzaj', 'Ławy fundamentowe|Płyta fundamentowa|Stopy|Do ustalenia'),
      PROJECT,
    ]],
    ['Izolacje przeciwwilgociowe i przeciwwodne', 'hydroizolacje', [
      area('Powierzchnia do izolacji'),
      choice('Gdzie', 'gdzie_izolacja', 'Fundamenty|Piwnica od wewnątrz|Taras lub balkon|Dach płaski|Łazienka'),
      choice('Czy jest zawilgocenie', 'zawilgocenie', 'Tak, widoczne|Tak, podejrzewam|Nie'),
    ]],
    ['Murowanie ścian', 'murowanie', [
      area('Powierzchnia ścian'),
      choice('Materiał', 'material', 'Pustak ceramiczny|Beton komórkowy|Silikat|Keramzyt|Pustak betonowy|Do ustalenia'),
      count('Liczba kondygnacji', 'kondygnacje'), PROJECT,
    ]],
    ['Stropy i schody betonowe', 'stropy', [
      area('Powierzchnia stropu'),
      choice('Rodzaj stropu', 'rodzaj_stropu', 'Teriva|Monolityczny|Płyta kanałowa|Drewniany|Do ustalenia'),
    ]],
    ['Konstrukcje żelbetowe', 'zelbet', [
      text('Zakres konstrukcji', 'zakres_zelbet', 'Np. słupy, wieńce, nadproża, schody'), PROJECT,
    ]],
    ['Konstrukcje stalowe', 'konstrukcje-stalowe', [
      text('Co ma powstać', 'co_stal', 'Np. wiata 6×9 m, antresola, hala'), PROJECT,
    ]],
    ['Domy szkieletowe i modułowe', 'domy-szkieletowe', [
      area('Powierzchnia użytkowa'),
      choice('Zakres', 'zakres_szkielet', 'Stan surowy|Stan deweloperski|Pod klucz|Do ustalenia'), PROJECT,
    ]],
    ['Stan surowy pod klucz', 'stan-surowy', [
      area('Powierzchnia użytkowa'), count('Liczba kondygnacji', 'kondygnacje'), PROJECT,
      choice('Zakres', 'zakres_surowy', 'Stan surowy otwarty|Stan surowy zamknięty|Do ustalenia'),
    ]],
    ['Kominy i wentylacja grawitacyjna', 'kominy', [
      count('Liczba kominów', 'liczba_kominow'), count('Wysokość komina', 'wysokosc', 'm'),
      choice('Zakres', 'zakres_komin', 'Nowy komin|Wkład kominowy|Naprawa|Przegląd kominiarski'),
    ]],
    ['Posadzki przemysłowe', 'posadzki-przemyslowe', [
      area('Powierzchnia posadzki'),
      choice('Rodzaj', 'rodzaj_posadzki', 'Betonowa zacierana|Żywiczna|Utwardzana powierzchniowo|Do ustalenia'),
    ]],
  ]],

  ['Dachy', 'dachy', [
    ['Więźba dachowa', 'wiezba-dachowa', [
      area('Powierzchnia połaci'), choice('Rodzaj dachu', 'rodzaj_dachu', 'Dwuspadowy|Czterospadowy|Kopertowy|Płaski|Wielospadowy'), PROJECT,
    ]],
    ['Pokrycie dachu', 'pokrycie-dachu', [
      area('Powierzchnia połaci'), count('Kąt nachylenia', 'kat', '°'),
      choice('Rodzaj pokrycia', 'rodzaj_pokrycia', 'Dachówka ceramiczna|Dachówka betonowa|Blachodachówka|Blacha na rąbek|Papa|Gont|Strzecha|Do ustalenia'),
      count('Liczba okien dachowych', 'okna_dachowe'),
    ]],
    ['Papa i dachy płaskie', 'dachy-plaskie', [
      area('Powierzchnia dachu'),
      choice('Rodzaj pokrycia', 'rodzaj_plaski', 'Papa termozgrzewalna|Membrana EPDM|Membrana PVC|Płynna papa|Do ustalenia'),
      choice('Czy jest przeciek', 'przeciek', 'Tak|Nie|Czasami przy ulewie'),
    ]],
    ['Obróbki blacharskie', 'obrobki-blacharskie', [
      length('Długość obróbek'), choice('Materiał', 'material_obrobki', 'Blacha stalowa powlekana|Ocynk|Miedź|Tytan-cynk|Aluminium|Do ustalenia'),
    ]],
    ['Rynny i orynnowanie', 'rynny', [
      length('Długość rynien'), count('Liczba rur spustowych', 'rury_spustowe'),
      choice('Materiał', 'material_rynny', 'PCV|Stal powlekana|Ocynk|Miedź|Tytan-cynk|Do ustalenia'),
    ]],
    ['Ocieplenie dachu i poddasza', 'ocieplenie-dachu', [
      area('Powierzchnia do ocieplenia'), count('Grubość izolacji', 'grubosc', 'cm'),
      choice('Materiał', 'material_ocieplenie', 'Wełna mineralna|Pianka PUR|Celuloza|Styropian|Do ustalenia'),
    ]],
    ['Okna dachowe i wyłazy', 'okna-dachowe', [
      count('Liczba okien', 'liczba_okien'), text('Wymiary okien', 'wymiary_okien', 'Np. 78×118 cm, 2 szt.'),
      choice('Zakres', 'zakres_okna_dach', 'Montaż w nowym dachu|Wymiana starych|Dorobienie w istniejącym dachu'),
    ]],
    ['Remont i naprawa dachu', 'remont-dachu', [
      text('Co jest nie tak', 'opis_usterki_dach', 'Np. przecieka przy kominie, zerwane dachówki po wichurze'),
      area('Powierzchnia dachu'), URGENCY,
    ]],
    ['Czyszczenie i impregnacja dachu', 'czyszczenie-dachu', [
      area('Powierzchnia dachu'), choice('Zakres', 'zakres_czysz', 'Mycie|Mycie i impregnacja|Mycie i malowanie|Usuwanie mchu'),
    ]],
    ['Instalacja odgromowa', 'odgromowka', [
      area('Powierzchnia dachu'),
      choice('Zakres', 'zakres_odgrom', 'Nowa instalacja|Naprawa|Pomiary i protokół'),
    ]],
  ]],

  ['Elewacje i ocieplenia', 'elewacje-i-ocieplenia', [
    ['Izolacja i ocieplenie ścian', 'izolacja-ocieplenie', [
      ['Powierzchnia ścian', 'powierzchnia_scian', 'number', 'm²', null, 'Łączna powierzchnia ścian do ocieplenia', 1],
      ['Powierzchnia otworów', 'powierzchnia_otworow', 'number', 'm²', null, 'Okna i drzwi — zostaną odjęte od powierzchni robót', 0],
      count('Liczba kondygnacji', 'kondygnacje', null, 'Wpływa na rusztowanie'),
      count('Grubość izolacji', 'grubosc', 'cm'),
      choice('Rodzaj izolacji', 'rodzaj_izolacji', 'Styropian|Styropian grafitowy|Wełna mineralna|Do ustalenia'),
    ]],
    ['Tynki elewacyjne', 'tynkowanie-elewacji', [
      area('Powierzchnia elewacji'),
      choice('Rodzaj tynku', 'rodzaj_tynku', 'Silikonowy|Silikatowy|Akrylowy|Mineralny|Mozaikowy|Do ustalenia'),
    ]],
    ['Malowanie elewacji', 'malowanie-elewacji', [
      area('Powierzchnia elewacji'), count('Liczba kondygnacji', 'kondygnacje'),
      choice('Stan elewacji', 'stan_elewacji', 'Dobry, tylko odświeżenie|Łuszcząca się farba|Pęknięcia|Zagrzybienie'),
    ]],
    ['Elewacje wentylowane i okładziny', 'elewacje-wentylowane', [
      area('Powierzchnia elewacji'),
      choice('Okładzina', 'okladzina', 'Płyty włóknocementowe|HPL|Drewno|Blacha|Kompozyt|Do ustalenia'),
    ]],
    ['Klinkier i kamień elewacyjny', 'klinkier', [
      area('Powierzchnia do obłożenia'), choice('Materiał', 'material_klinkier', 'Cegła klinkierowa|Płytka klinkierowa|Kamień naturalny|Konglomerat'),
    ]],
    ['Renowacja i czyszczenie elewacji', 'renowacja-elewacji', [
      area('Powierzchnia elewacji'),
      choice('Zakres', 'zakres_renowacja', 'Mycie ciśnieniowe|Usuwanie graffiti|Uzupełnianie ubytków|Renowacja zabytkowa'),
    ]],
    ['Ocieplenie od wewnątrz', 'ocieplenie-wewnetrzne', [
      area('Powierzchnia ścian'), choice('Powód', 'powod_ocieplenia', 'Zimna ściana|Zagrzybienie|Brak zgody na ocieplenie z zewnątrz|Zabytek'),
    ]],
    ['Rusztowania — montaż i wynajem', 'rusztowania', [
      area('Powierzchnia elewacji'), count('Wysokość', 'wysokosc_rusztowania', 'm'),
      count('Na ile dni', 'dni_rusztowanie', 'dni'),
    ]],
  ]],

  ['Stolarka i ślusarka', 'stolarka', [
    ['Okna — montaż i wymiana', 'okna-montaz', [
      count('Liczba okien', 'liczba_okien'), text('Wymiary okien', 'wymiary_okien', 'Np. 150×150 cm — 3 szt., 90×150 cm — 2 szt.'),
      choice('Materiał', 'material_okna', 'PCV|Drewno|Aluminium|Drewno-aluminium|Do ustalenia'),
      choice('Zakres', 'zakres_okna', 'Wymiana w istniejących otworach|Montaż w nowym budynku|Poszerzenie otworów'),
      choice('Kto kupuje okna', 'kto_okna', 'Wykonawca|Ja sam|Do ustalenia'),
    ]],
    ['Drzwi zewnętrzne', 'drzwi-zewnetrzne', [
      count('Liczba drzwi', 'liczba_drzwi'), text('Wymiary', 'wymiary_drzwi', 'Np. 90×200 cm, prawe'),
      choice('Materiał', 'material_drzwi', 'Stalowe|Drewniane|Aluminiowe|PCV|Do ustalenia'),
    ]],
    ['Drzwi wewnętrzne', 'drzwi-wewnetrzne', [
      count('Liczba skrzydeł', 'liczba_skrzydel'),
      choice('Zakres', 'zakres_drzwi_wew', 'Montaż nowych z ościeżnicą|Wymiana skrzydeł|Regulacja i naprawa'),
    ]],
    ['Bramy garażowe', 'bramy-garazowe', [
      count('Liczba bram', 'liczba_bram'), text('Wymiary otworu', 'wymiary_bramy', 'Np. 250×215 cm'),
      choice('Rodzaj', 'rodzaj_bramy', 'Segmentowa|Roletowa|Uchylna|Dwuskrzydłowa|Do ustalenia'),
      choice('Napęd', 'naped_bramy', 'Tak, z automatyką|Ręczna|Do ustalenia'),
    ]],
    ['Rolety, żaluzje i moskitiery', 'rolety', [
      count('Liczba okien', 'liczba_okien'),
      choice('Rodzaj', 'rodzaj_rolet', 'Rolety zewnętrzne|Rolety wewnętrzne|Żaluzje fasadowe|Moskitiery|Plisy'),
    ]],
    ['Parapety', 'parapety', [
      count('Liczba parapetów', 'liczba_parapetow'), length('Łączna długość'),
      choice('Rodzaj', 'rodzaj_parapetu', 'Wewnętrzne|Zewnętrzne|Jedne i drugie'),
    ]],
    ['Schody drewniane i balustrady', 'schody-drewniane', [
      count('Liczba stopni', 'stopnie'),
      choice('Rodzaj', 'rodzaj_schodow', 'Policzkowe|Dywanowe|Zabiegowe|Spiralne|Na beton'),
      choice('Materiał', 'material_schodow', 'Dąb|Buk|Jesion|Sosna|Do ustalenia'),
    ]],
    ['Zabudowa stolarska na wymiar', 'zabudowa-stolarska', [
      text('Co ma powstać', 'co_zabudowa', 'Np. szafa wnękowa 3 m, zabudowa skosów na poddaszu'),
      length('Łączna długość zabudowy'),
    ]],
    ['Ślusarka: kraty, balustrady stalowe', 'slusarka', [
      text('Co ma powstać', 'co_slusarka', 'Np. balustrada balkonowa 6 mb, krata do piwnicy'),
      length('Łączna długość'),
    ]],
  ]],

  ['Remonty i wykończenia', 'remonty-i-wykonczenia', [
    ['Remont kompleksowy pod klucz', 'wykonczenie-pod-klucz', [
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
    ['Tapety i dekoracje ścienne', 'tapety', [
      area('Powierzchnia do oklejenia'),
      choice('Rodzaj', 'rodzaj_tapety', 'Tapeta papierowa|Winylowa|Flizelinowa|Fototapeta|Panele ścienne'),
    ]],
    ['Płytki — łazienka i kuchnia', 'plytki', [
      area('Powierzchnia płytek'), count('Liczba pomieszczeń', 'pomieszczenia'),
      choice('Format płytek', 'format_plytek', 'Małe do 30 cm|Standard 60×60|Wielki format|Mozaika|Do ustalenia'),
      choice('Czy trzeba skuć stare', 'skuwanie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Podłogi: panele, deski, parkiet', 'podlogi', [
      area('Powierzchnia podłogi'),
      choice('Rodzaj podłogi', 'rodzaj', 'Panele|Deska warstwowa|Parkiet|Winyl|Wykładzina|Do ustalenia'),
      choice('Czy potrzebne wyrównanie', 'wyrownanie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Cyklinowanie i renowacja parkietu', 'cyklinowanie', [
      area('Powierzchnia podłogi'),
      choice('Wykończenie', 'wykonczenie_parkiet', 'Lakier|Olej|Wosk|Do ustalenia'),
    ]],
    ['Wylewki i posadzki', 'wylewki', [
      area('Powierzchnia wylewki'), count('Grubość wylewki', 'grubosc_wylewki', 'cm'),
      choice('Rodzaj', 'rodzaj_wylewki', 'Cementowa|Anhydrytowa|Samopoziomująca|Jastrych|Do ustalenia'),
      choice('Czy pod ogrzewanie podłogowe', 'pod_ogrzewanie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Zabudowa karton-gips', 'zabudowa-gk', [
      area('Powierzchnia zabudowy'),
      choice('Co powstaje', 'co_gk', 'Ścianki działowe|Sufit podwieszany|Zabudowa skosów|Obudowa rur|Wnęki i półki'),
    ]],
    ['Sufity podwieszane i napinane', 'sufity', [
      area('Powierzchnia sufitu'),
      choice('Rodzaj', 'rodzaj_sufitu', 'Karton-gips|Napinany|Kasetonowy|Listwy i panele'),
    ]],
    ['Łazienki pod klucz', 'lazienki', [
      ['Powierzchnia łazienki', 'powierzchnia', 'number', 'm²', null, null, 1],
      area('Powierzchnia płytek'),
      choice('Zakres', 'zakres_prac', 'Remont kompleksowy|Tylko płytki|Tylko instalacje|Wymiana armatury'),
      choice('Przenoszenie instalacji', 'instalacje', 'Tak|Nie|Nie wiem'),
    ]],
    ['Kuchnie — montaż i zabudowa', 'kuchnie', [
      length('Długość zabudowy'),
      choice('Zakres', 'zakres_kuchnia', 'Montaż gotowych mebli|Zabudowa na wymiar|Wymiana frontów|Montaż AGD'),
    ]],
    ['Adaptacja poddasza', 'adaptacja-poddasza', [
      area('Powierzchnia poddasza'), count('Wysokość w kalenicy', 'wysokosc_kalenica', 'm'),
      choice('Zakres', 'zakres_poddasze', 'Ocieplenie i zabudowa|Pod klucz z instalacjami|Do ustalenia'),
    ]],
    ['Wyburzanie ścian działowych', 'wyburzanie-scian', [
      length('Długość ścian do rozbiórki'),
      choice('Czy ściana nośna', 'sciana_nosna', 'Nie|Tak|Nie wiem — potrzebna opinia'),
      choice('Wywóz gruzu', 'wywoz_gruzu', 'Tak, w cenie|Nie|Do ustalenia'),
    ]],
    ['Mikrocement, żywice i beton dekoracyjny', 'mikrocement', [
      area('Powierzchnia'), choice('Gdzie', 'gdzie_mikrocement', 'Podłoga|Ściany|Łazienka|Blat|Schody'),
    ]],
  ]],

  ['Instalacje elektryczne', 'instalacje-elektryczne', [
    ['Instalacja elektryczna w nowym budynku', 'elektryka-nowa', [
      area('Powierzchnia lokalu'), count('Liczba punktów elektrycznych', 'punkty', 'szt.', 'Gniazdka, włączniki, oświetlenie'),
      file('Rzut z planowanymi punktami', 'rzut', 'Możesz dołączyć rzut, szkic lub zdjęcie planu'),
      count('Liczba kondygnacji', 'kondygnacje'), PROJECT,
    ]],
    ['Wymiana instalacji elektrycznej', 'elektryka', [
      area('Powierzchnia lokalu'), count('Liczba punktów elektrycznych', 'punkty', 'szt.', 'Gniazdka, włączniki, oświetlenie'),
      file('Rzut z planowanymi punktami', 'rzut', 'Możesz dołączyć rzut lub szkic'),
      choice('Zakres', 'zakres_prac', 'Nowa instalacja|Wymiana instalacji|Rozbudowa|Naprawa'),
      BUILD_YEAR,
    ]],
    ['Rozdzielnice i zabezpieczenia', 'rozdzielnice', [
      choice('Zakres', 'zakres_rozdzielnica', 'Nowa rozdzielnica|Wymiana starej|Dołożenie obwodów|Przegląd'),
      count('Liczba obwodów', 'obwody'),
      choice('Czy są korkowe bezpieczniki', 'korki', 'Tak|Nie|Nie wiem'),
    ]],
    ['Oświetlenie i LED', 'oswietlenie', [
      count('Liczba punktów świetlnych', 'punkty_swietlne'),
      choice('Rodzaj', 'rodzaj_oswietlenia', 'Oprawy sufitowe|Taśmy LED|Oświetlenie zewnętrzne|Halogeny podtynkowe|Szyny'),
    ]],
    ['Gniazda i punkty elektryczne', 'gniazda', [
      count('Liczba punktów', 'punkty'),
      choice('Zakres', 'zakres_gniazda', 'Dołożenie nowych|Wymiana osprzętu|Przeniesienie|Naprawa'),
    ]],
    ['Pomiary i protokoły elektryczne', 'pomiary-elektryczne', [
      area('Powierzchnia lokalu'),
      choice('Po co pomiar', 'cel_pomiaru', 'Odbiór nowej instalacji|Przegląd okresowy|Do ubezpieczenia|Po awarii'),
    ]],
    ['Przyłącze energetyczne', 'przylacze-energetyczne', [
      choice('Etap', 'etap_przylacza', 'Mam warunki przyłączenia|Składam wniosek|Dopiero planuję|Nie wiem'),
      power('Moc przyłączeniowa'),
      choice('Rodzaj', 'rodzaj_przylacza', 'Budowa domu|Plac budowy|Zwiększenie mocy|Przeniesienie licznika'),
    ]],
    ['Ładowarki do aut elektrycznych', 'ladowarki-ev', [
      power('Moc ładowarki'), choice('Gdzie', 'gdzie_ladowarka', 'Garaż|Podjazd|Parking wspólny|Firma'),
      count('Odległość od rozdzielnicy', 'odleglosc', 'm'),
    ]],
    ['Zasilanie awaryjne i agregaty', 'zasilanie-awaryjne', [
      power('Moc potrzebna'),
      choice('Rodzaj', 'rodzaj_zasilania', 'Agregat|UPS|Magazyn energii|Do ustalenia'),
    ]],
    ['Awaria elektryczna', 'awaria-elektryczna', [
      text('Co się dzieje', 'opis_awarii', 'Np. wybija bezpiecznik przy włączeniu pralki'), URGENCY,
    ]],
  ]],

  ['Instalacje wodne i grzewcze', 'instalacje-sanitarne', [
    ['Wod-kan w nowym budynku', 'wod-kan-nowy', [
      area('Powierzchnia lokalu'), count('Liczba punktów wodnych', 'punkty_wodne', 'szt.', 'Umywalki, WC, prysznic, pralka, zmywarka'),
      count('Liczba łazienek', 'lazienki'), file('Rzut instalacji', 'rzut_wodkan', 'Jeśli masz projekt lub szkic'),
    ]],
    ['Wymiana instalacji wod-kan', 'wod-kan', [
      count('Liczba punktów wodnych', 'punkty_wodne', 'szt.', 'Umywalki, WC, prysznic, pralka, zmywarka'),
      area('Powierzchnia lokalu'), BUILD_YEAR,
      choice('Rodzaj rur teraz', 'rury_teraz', 'Stalowe ocynkowane|Miedziane|PP|PEX|Nie wiem'),
    ]],
    ['Biały montaż', 'bialy-montaz', [
      count('Liczba urządzeń', 'liczba_urzadzen', 'szt.', 'Umywalka, WC, kabina, wanna, bateria'),
      text('Co dokładnie', 'co_bialy_montaz', 'Np. WC podtynkowe, kabina 90×90, umywalka z szafką'),
    ]],
    ['Ogrzewanie centralne i grzejniki', 'ogrzewanie-co', [
      area('Powierzchnia ogrzewana'), count('Liczba grzejników', 'grzejniki'),
      choice('Źródło ciepła', 'zrodlo_ciepla', 'Kocioł gazowy|Pompa ciepła|Kocioł na pellet|Kocioł węglowy|Elektryczne|Do ustalenia'),
      SCOPE_INST,
    ]],
    ['Ogrzewanie podłogowe', 'ogrzewanie-podlogowe', [
      area('Powierzchnia podłogówki'), count('Liczba pętli', 'petle'),
      choice('Rodzaj', 'rodzaj_podlogowki', 'Wodne|Elektryczne (mata)|Do ustalenia'),
      choice('Etap', 'etap_podlogowka', 'Przed wylewką|Po wylewce|Remont z kuciem|Nie wiem'),
    ]],
    ['Kotły gazowe — montaż i wymiana', 'kotly-gazowe', [
      power('Moc kotła'), area('Powierzchnia ogrzewana'),
      choice('Zakres', 'zakres_kociol', 'Nowy montaż|Wymiana starego kotła|Serwis i przegląd|Naprawa'),
    ]],
    ['Pompy ciepła', 'pompy-ciepla', [
      area('Powierzchnia ogrzewana'), power('Moc pompy'),
      choice('Rodzaj', 'rodzaj_pompy', 'Powietrze-woda|Gruntowa|Powietrze-powietrze|Do ustalenia'),
      choice('Co jest teraz', 'obecne_zrodlo', 'Kocioł węglowy|Kocioł gazowy|Ogrzewanie elektryczne|Nowy budynek|Inne'),
      choice('Rodzaj grzejników', 'grzejniki_pompa', 'Podłogówka|Grzejniki|Jedno i drugie|Nie wiem'),
    ]],
    ['Kotły na pellet i biomasę', 'kotly-pellet', [
      power('Moc kotła'), area('Powierzchnia ogrzewana'),
      choice('Czy jest miejsce na magazyn', 'magazyn_pellet', 'Tak|Nie|Do ustalenia'),
    ]],
    ['Kominki i piece', 'kominki', [
      choice('Rodzaj', 'rodzaj_kominka', 'Wkład z zabudową|Koza wolnostojąca|Piec kaflowy|Biokominek|Z płaszczem wodnym'),
      choice('Czy jest komin', 'jest_komin', 'Tak, sprawny|Tak, do sprawdzenia|Nie ma|Nie wiem'),
      area('Powierzchnia do ogrzania'),
    ]],
    ['Instalacja gazowa', 'gaz', [
      count('Liczba punktów gazowych', 'punkty_gazowe'),
      choice('Zakres', 'zakres_gaz', 'Nowa instalacja|Przeróbka|Przyłącze|Próba szczelności|Usunięcie awarii'),
      choice('Czy jest projekt', 'projekt_gaz', 'Tak|Nie|Nie wiem, czy potrzebny'),
    ]],
    ['Przyłącze wody i kanalizacji', 'przylacze-wod-kan', [
      count('Odległość do sieci', 'odleglosc_siec', 'm'),
      choice('Co przyłączamy', 'co_przylacze', 'Wodę|Kanalizację|Jedno i drugie'),
      choice('Etap', 'etap_przylacza', 'Mam warunki techniczne|Składam wniosek|Dopiero planuję'),
    ]],
    ['Szamba i oczyszczalnie', 'szamba-oczyszczalnie', [
      count('Liczba osób w domu', 'liczba_osob', 'os.'),
      choice('Rodzaj', 'rodzaj_szamba', 'Zbiornik bezodpływowy|Oczyszczalnia biologiczna|Drenaż rozsączający|Do ustalenia'),
      count('Pojemność', 'pojemnosc', 'm³'),
    ]],
    ['Studnie i pompy głębinowe', 'studnie', [
      count('Głębokość studni', 'glebokosc_studni', 'm', 'Jeśli wiesz albo sąsiedzi mają podobną'),
      choice('Zakres', 'zakres_studnia', 'Nowy odwiert|Pompa do istniejącej studni|Hydrofor|Naprawa'),
    ]],
    ['Odwodnienia i drenaż', 'drenaz', [
      length('Długość drenażu'), area('Powierzchnia do odwodnienia'),
      choice('Problem', 'problem_woda', 'Woda w piwnicy|Stojąca woda na działce|Woda z dachu|Zapobiegawczo'),
    ]],
    ['Awaria hydrauliczna i przecieki', 'awaria-hydrauliczna', [
      text('Co się dzieje', 'opis_awarii', 'Np. cieknie pod zlewem, mokra ściana w łazience'), URGENCY,
    ]],
    ['Udrażnianie kanalizacji', 'udraznianie', [
      choice('Co jest zatkane', 'co_zatkane', 'Zlew|WC|Prysznic lub wanna|Pion|Rura na zewnątrz|Nie wiem'), URGENCY,
    ]],
  ]],

  ['Wentylacja i klimatyzacja', 'wentylacja-klimatyzacja', [
    ['Wentylacja mechaniczna', 'wentylacja', [
      area('Powierzchnia lokalu'), count('Liczba pomieszczeń', 'pomieszczenia'),
      choice('Rodzaj', 'rodzaj_wentylacji', 'Wywiewna|Nawiewno-wywiewna|Grawitacyjna do poprawy|Do ustalenia'),
    ]],
    ['Rekuperacja', 'rekuperacja', [
      area('Powierzchnia domu'), count('Liczba pomieszczeń', 'pomieszczenia'),
      choice('Etap budowy', 'etap_rekuperacja', 'Stan surowy — można prowadzić kanały|Dom wykończony|Remont generalny'),
      choice('Rodzaj rozprowadzenia', 'rozprowadzenie', 'Kanały sztywne|System rurowy|Do ustalenia'),
    ]],
    ['Klimatyzacja — montaż', 'klimatyzacja', [
      count('Liczba pomieszczeń', 'pomieszczenia'), area('Powierzchnia do schłodzenia'),
      choice('Rodzaj', 'rodzaj_klimy', 'Split (1 jednostka)|Multi-split|Kanałowa|Przenośna|Do ustalenia'),
      count('Odległość jednostki zewnętrznej', 'odleglosc_jedn', 'm', 'Od miejsca montażu wewnątrz'),
    ]],
    ['Serwis i czyszczenie klimatyzacji', 'serwis-klimatyzacji', [
      count('Liczba jednostek', 'liczba_jednostek'),
      choice('Zakres', 'zakres_serwis_klima', 'Czyszczenie i odgrzybianie|Uzupełnienie czynnika|Przegląd|Naprawa'),
    ]],
    ['Wentylacja kuchni i garaży', 'wentylacja-kuchnia', [
      choice('Gdzie', 'gdzie_wentylacja', 'Kuchnia (okap)|Garaż|Kotłownia|Lokal gastronomiczny|Warsztat'),
      length('Długość kanałów'),
    ]],
    ['Czyszczenie kanałów wentylacyjnych', 'czyszczenie-wentylacji', [
      count('Liczba pionów lub kanałów', 'liczba_kanalow'),
      choice('Rodzaj budynku', 'budynek_wentylacja', 'Dom jednorodzinny|Blok|Lokal usługowy|Restauracja'),
    ]],
  ]],

  ['Energia odnawialna', 'energia-odnawialna', [
    ['Fotowoltaika', 'fotowoltaika', [
      power('Planowana moc instalacji'),
      count('Roczne zużycie prądu', 'zuzycie_pradu', 'kWh', 'Znajdziesz je na rachunku'),
      choice('Gdzie montaż', 'gdzie_pv', 'Dach skośny|Dach płaski|Grunt|Jeszcze nie wiem'),
      choice('Rodzaj pokrycia dachu', 'pokrycie_pv', 'Blachodachówka|Dachówka|Papa|Blacha trapezowa|Nie dotyczy'),
      choice('Czy z magazynem energii', 'magazyn_pv', 'Tak|Nie|Poproszę o wycenę obu wariantów'),
    ]],
    ['Magazyny energii', 'magazyny-energii', [
      count('Pojemność magazynu', 'pojemnosc_magazynu', 'kWh'),
      choice('Czy jest już fotowoltaika', 'jest_pv', 'Tak|Nie, planuję razem|Nie'),
    ]],
    ['Kolektory słoneczne', 'kolektory', [
      count('Liczba osób w domu', 'liczba_osob', 'os.'),
      count('Pojemność zasobnika', 'zasobnik', 'l'),
    ]],
    ['Audyt energetyczny i termowizja', 'audyt-energetyczny', [
      area('Powierzchnia budynku'), BUILD_YEAR,
      choice('Po co audyt', 'cel_audytu', 'Dotacja Czyste Powietrze|Kredyt|Szukam strat ciepła|Przed termomodernizacją'),
    ]],
    ['Termomodernizacja kompleksowa', 'termomodernizacja', [
      area('Powierzchnia budynku'), BUILD_YEAR,
      choice('Zakres', 'zakres_termo', 'Ocieplenie i okna|Ocieplenie i nowe źródło ciepła|Kompleksowo|Do ustalenia'),
      choice('Czy z dotacją', 'dotacja', 'Tak, Czyste Powietrze|Tak, inna|Bez dotacji|Nie wiem'),
    ]],
  ]],

  ['Teletechnika i zabezpieczenia', 'teletechnika', [
    ['Sieć LAN i internet', 'siec-lan', [
      count('Liczba punktów sieciowych', 'punkty_lan'), area('Powierzchnia lokalu'),
      choice('Zakres', 'zakres_lan', 'Okablowanie strukturalne|Wi-Fi mesh|Szafa rack|Naprawa i diagnostyka'),
    ]],
    ['Alarmy', 'alarmy', [
      count('Liczba czujek', 'czujki'), area('Powierzchnia obiektu'),
      choice('Rodzaj', 'rodzaj_alarmu', 'Przewodowy|Bezprzewodowy|Do ustalenia'),
      choice('Czy z monitoringiem agencji', 'agencja', 'Tak|Nie|Do ustalenia'),
    ]],
    ['Monitoring i kamery', 'monitoring', [
      count('Liczba kamer', 'kamery'),
      choice('Gdzie', 'gdzie_kamery', 'Dom i obejście|Firma|Hala|Mieszkanie|Plac budowy'),
      choice('Czy jest okablowanie', 'okablowanie_cctv', 'Tak|Nie|Nie wiem'),
    ]],
    ['Domofony i wideodomofony', 'domofony', [
      count('Liczba lokali', 'lokale'),
      choice('Rodzaj', 'rodzaj_domofonu', 'Domofon|Wideodomofon|Z otwieraniem bramy|Wymiana istniejącego'),
    ]],
    ['Inteligentny dom', 'smart-home', [
      area('Powierzchnia lokalu'),
      choice('Co ma działać', 'zakres_smart', 'Oświetlenie|Ogrzewanie|Rolety|Wszystko razem|Jeszcze nie wiem'),
      choice('Etap', 'etap_smart', 'Stan surowy|Remont|Gotowy dom — rozwiązania bezprzewodowe'),
    ]],
    ['Anteny TV i SAT', 'anteny', [
      choice('Rodzaj', 'rodzaj_anteny', 'Naziemna DVB-T|Satelitarna|Instalacja zbiorcza|Naprawa i ustawienie'),
      count('Liczba gniazd TV', 'gniazda_tv'),
    ]],
    ['Systemy przeciwpożarowe', 'ppoz', [
      area('Powierzchnia obiektu'),
      choice('Zakres', 'zakres_ppoz', 'Czujki dymu|System SAP|Oddymianie|Przegląd i odbiór'),
    ]],
  ]],

  ['Prace wokół domu', 'prace-wokol-domu', [
    ['Kostka brukowa i podjazdy', 'bruk-kostka', [
      ['Powierzchnia', 'powierzchnia', 'number', 'm²', null, 'Powierzchnia do ułożenia', 1],
      choice('Rodzaj kostki', 'rodzaj_kostki', 'Betonowa|Granitowa|Klinkierowa|Płyty tarasowe|Do ustalenia'),
      choice('Obciążenie', 'obciazenie', 'Ruch pieszy|Samochód osobowy|Samochód ciężarowy'),
      choice('Czy potrzebne odwodnienie', 'odwodnienie', 'Tak|Nie|Nie wiem'),
    ]],
    ['Tarasy drewniane i kompozytowe', 'tarasy-drewniane', [
      area('Powierzchnia tarasu'),
      choice('Materiał', 'material_tarasu', 'Deska kompozytowa|Drewno egzotyczne|Modrzew|Sosna impregnowana|Do ustalenia'),
      choice('Podłoże', 'podloze_taras', 'Beton|Grunt|Stare legary|Dach lub strop'),
    ]],
    ['Tarasy i schody betonowe', 'tarasy-betonowe', [
      area('Powierzchnia tarasu'), count('Liczba stopni', 'stopnie'),
      choice('Wykończenie', 'wykonczenie_tarasu', 'Płytki mrozoodporne|Kamień|Żywica|Beton szlifowany|Do ustalenia'),
    ]],
    ['Ogrodzenia', 'ogrodzenia', [
      ['Długość ogrodzenia', 'dlugosc', 'number', 'mb', null, 'Długość w metrach bieżących', 1],
      count('Wysokość', 'wysokosc', 'm'),
      choice('Rodzaj ogrodzenia', 'rodzaj', 'Panelowe|Siatka|Murowane|Drewniane|Metalowe kute|Gabiony|Do ustalenia'),
      count('Liczba bram i furtek', 'bramy'),
    ]],
    ['Bramy wjazdowe i automatyka', 'bramy', [
      count('Szerokość bramy', 'szerokosc_bramy', 'm'),
      choice('Rodzaj', 'rodzaj_bramy_wjazd', 'Przesuwna|Dwuskrzydłowa|Do ustalenia'),
      choice('Automatyka', 'automatyka', 'Tak, z napędem|Ręczna|Napęd do istniejącej bramy'),
    ]],
    ['Altany, wiaty i pergole', 'altany', [
      area('Powierzchnia zadaszenia'),
      choice('Co ma powstać', 'co_altana', 'Altana|Wiata samochodowa|Pergola|Zadaszenie tarasu|Domek narzędziowy'),
    ]],
    ['Mury oporowe i schody zewnętrzne', 'mury-oporowe', [
      length('Długość muru'), count('Wysokość muru', 'wysokosc_muru', 'm'),
      choice('Materiał', 'material_muru', 'Bloczki betonowe|Gabiony|Kamień|Palisada|Do ustalenia'),
    ]],
    ['Nawadnianie ogrodu', 'nawadnianie', [
      area('Powierzchnia do nawadniania'),
      choice('Źródło wody', 'zrodlo_wody', 'Wodociąg|Studnia|Zbiornik na deszczówkę|Nie wiem'),
    ]],
    ['Trawniki i zakładanie ogrodów', 'ogrody', [
      area('Powierzchnia terenu'),
      choice('Zakres', 'zakres_ogrod', 'Trawnik z siewu|Trawnik z rolki|Nasadzenia|Projekt i wykonanie|Pielęgnacja'),
    ]],
    ['Wycinka drzew i karczowanie', 'wycinka-drzew', [
      count('Liczba drzew', 'liczba_drzew'),
      choice('Trudność', 'trudnosc_wycinki', 'Wolna przestrzeń|Blisko budynku|Blisko linii energetycznej|Nie wiem'),
      choice('Czy jest zgoda', 'zgoda_wycinka', 'Tak|Nie|Nie wiem, czy potrzebna'),
    ]],
    ['Oczka wodne i baseny', 'baseny', [
      area('Powierzchnia lustra wody'), count('Głębokość', 'glebokosc_basen', 'm'),
      choice('Rodzaj', 'rodzaj_basenu', 'Basen betonowy|Basen poliestrowy|Oczko wodne|Staw kąpielowy|Jacuzzi'),
    ]],
    ['Garaże blaszane i kontenery', 'garaze-blaszane', [
      text('Wymiary', 'wymiary_garazu', 'Np. 3×5 m, brama z przodu'),
      choice('Czy jest podłoże', 'podloze_garaz', 'Tak, płyta betonowa|Tak, kostka|Nie ma, potrzebne przygotowanie'),
    ]],
  ]],

  ['Drobne prace i usługi', 'drobne-prace', [
    ['Montaż mebli i półek', 'montaz-mebli', [
      text('Co trzeba zmontować', 'co_montaz', 'Np. szafa 2 m, 3 półki, komoda', 1),
      count('Liczba elementów', 'liczba'),
    ]],
    ['Montaż AGD', 'montaz-agd', [
      text('Jakie urządzenia', 'co_agd', 'Np. zmywarka do zabudowy, płyta indukcyjna, okap'),
      choice('Czy są przyłącza', 'przylacza_agd', 'Tak, wszystko gotowe|Trzeba doprowadzić|Nie wiem'),
    ]],
    ['Wieszanie i montaż drobiazgów', 'wieszanie', [
      text('Co powiesić', 'co_wieszanie', 'Np. telewizor 55", karnisze w 3 oknach, lustro, półki'),
      choice('Rodzaj ściany', 'rodzaj_sciany', 'Beton|Cegła|Karton-gips|Nie wiem'),
    ]],
    ['Regulacja drzwi i okien', 'regulacja-okien', [
      count('Liczba okien i drzwi', 'liczba_okien_drzwi'),
      text('Co nie działa', 'co_nie_dziala', 'Np. okno nie domyka się na dole, wieje przy ramie'),
    ]],
    ['Drobne naprawy hydrauliczne', 'drobne-hydrauliczne', [
      text('Opis usterki', 'opis_usterki', 'Co dokładnie jest do naprawienia', 1), URGENCY,
    ]],
    ['Drobne naprawy elektryczne', 'drobne-elektryczne', [
      text('Opis usterki', 'opis_usterki', 'Co dokładnie jest do naprawienia', 1), URGENCY,
    ]],
    ['Drobne naprawy ogólne', 'drobne-naprawy', [
      text('Opis usterki', 'opis_usterki', 'Co dokładnie jest do naprawienia', 1), URGENCY,
    ]],
    ['Poprawki malarskie', 'poprawki-malarskie', [
      area('Powierzchnia do poprawek'),
      text('Co poprawić', 'co_poprawki', 'Np. zarysowania w korytarzu, plama po zalaniu'),
    ]],
    ['Złota rączka — godziny pracy', 'zlota-raczka', [
      text('Lista drobiazgów', 'lista_drobiazgow', 'Wypisz wszystko, co się zebrało — wykonawca oszacuje czas'),
      count('Szacowany czas', 'czas', 'godz.', 'Jeśli potrafisz ocenić'),
    ]],
    ['Sprzątanie po remoncie', 'sprzatanie', [
      area('Powierzchnia do sprzątania'),
      choice('Zakres', 'zakres_sprzatanie', 'Po remoncie|Po budowie|Mycie okien|Pranie wykładzin'),
    ]],
    ['Wywóz gruzu i odpadów', 'wywoz-gruzu', [
      count('Szacowana ilość', 'ilosc_gruzu', 'm³', 'Albo liczba worków big-bag'),
      choice('Czy trzeba znosić', 'znoszenie', 'Nie, gruz jest na dole|Tak, z piętra|Tak, bez windy'),
    ]],
    ['Transport i przeprowadzki', 'transport', [
      text('Co i skąd dokąd', 'co_transport', 'Np. meble z mieszkania na 3. piętrze, 15 km'),
      choice('Czy potrzebni ludzie do noszenia', 'noszenie', 'Tak|Nie, tylko transport|Do ustalenia'),
    ]],
  ]],

  ['Dokumentacja i nadzór', 'dokumentacja-nadzor', [
    ['Projekt domu i adaptacja', 'projekt-domu', [
      area('Planowana powierzchnia'),
      choice('Etap', 'etap_projekt', 'Mam projekt gotowy do adaptacji|Szukam projektu|Projekt indywidualny|Nie wiem'),
    ]],
    ['Projekt instalacji', 'projekt-instalacji', [
      choice('Jaka instalacja', 'jaka_instalacja', 'Elektryczna|Wod-kan|Ogrzewanie|Gazowa|Wentylacja|Kilka naraz'),
      area('Powierzchnia obiektu'),
    ]],
    ['Kierownik budowy i nadzór', 'kierownik-budowy', [
      area('Powierzchnia obiektu'),
      choice('Zakres', 'zakres_nadzor', 'Kierownik budowy|Inspektor nadzoru|Doradztwo przy odbiorach|Dziennik budowy'),
      text('Planowany czas budowy', 'czas_budowy', 'Np. od marca do października 2027'),
    ]],
    ['Odbiór techniczny mieszkania', 'odbior-mieszkania', [
      area('Powierzchnia mieszkania'),
      choice('Rodzaj', 'rodzaj_odbioru', 'Odbiór od dewelopera|Odbiór po remoncie|Odbiór domu|Ponowny odbiór'),
      choice('Termin odbioru', 'termin_odbioru', 'Mam wyznaczony|Jeszcze nie|Za kilka dni'),
    ]],
    ['Geodeta — pomiary i mapy', 'geodeta', [
      choice('Czego potrzebujesz', 'co_geodeta', 'Mapa do celów projektowych|Wytyczenie budynku|Inwentaryzacja powykonawcza|Podział działki|Wznowienie granic'),
      area('Powierzchnia działki'),
    ]],
    ['Świadectwo charakterystyki energetycznej', 'swiadectwo-energetyczne', [
      area('Powierzchnia lokalu'), BUILDING,
      choice('Po co', 'cel_swiadectwa', 'Sprzedaż|Wynajem|Odbiór budynku|Dotacja'),
    ]],
    ['Kosztorys budowlany', 'kosztorys', [
      area('Powierzchnia obiektu'),
      choice('Po co kosztorys', 'cel_kosztorysu', 'Do kredytu|Do dotacji|Do przetargu|Dla siebie — żeby wiedzieć'),
      file('Projekt lub dokumentacja', 'projekt_plik', 'Jeśli masz plik, dołącz go'),
    ]],
    ['Ekspertyza i opinia techniczna', 'ekspertyza', [
      text('Czego dotyczy', 'czego_ekspertyza', 'Np. pęknięcie ściany nośnej, zawilgocenie, stan dachu'),
      BUILDING, BUILD_YEAR,
    ]],
  ]],
];

/** Drzewo materiałowe dla hurtowni — pokrywa te same branże. */
const MATERIAL_TREE = [
  ['Materiały murowe i konstrukcyjne', 'mat-murowe', [
    ['Pustaki, bloczki i cegły', 'mat-pustaki'], ['Beton i zaprawy', 'mat-beton'],
    ['Stal zbrojeniowa', 'mat-stal'], ['Drewno konstrukcyjne', 'mat-drewno'],
    ['Stropy i nadproża', 'mat-stropy'],
  ]],
  ['Pokrycia dachowe', 'mat-dachowe', [
    ['Dachówki', 'mat-dachowki'], ['Blachodachówka i blacha', 'mat-blacha'],
    ['Papa i membrany', 'mat-papa'], ['Rynny i obróbki', 'mat-rynny'],
    ['Okna dachowe', 'mat-okna-dachowe'],
  ]],
  ['Izolacje i chemia budowlana', 'mat-izolacje', [
    ['Styropian', 'mat-styropian'], ['Wełna mineralna', 'mat-welna'],
    ['Hydroizolacje', 'mat-hydroizolacje'], ['Kleje i zaprawy', 'mat-kleje'],
    ['Pianki i uszczelniacze', 'mat-pianki'],
  ]],
  ['Wykończenie wnętrz', 'mat-wykonczenie', [
    ['Płytki i gres', 'mat-plytki'], ['Panele i podłogi', 'mat-podlogi'],
    ['Farby i tynki wewnętrzne', 'mat-farby'], ['Płyty gipsowo-kartonowe', 'mat-gk'],
    ['Drzwi wewnętrzne', 'mat-drzwi'],
  ]],
  ['Instalacje sanitarne i grzewcze', 'mat-sanitarne', [
    ['Rury i kształtki', 'mat-rury'], ['Armatura i ceramika', 'mat-armatura'],
    ['Grzejniki i ogrzewanie podłogowe', 'mat-grzejniki'], ['Kotły i pompy ciepła', 'mat-kotly'],
    ['Zbiorniki i oczyszczalnie', 'mat-zbiorniki'],
  ]],
  ['Elektryka i teletechnika', 'mat-elektryka', [
    ['Przewody i kable', 'mat-przewody'], ['Osprzęt i rozdzielnice', 'mat-osprzet'],
    ['Oświetlenie', 'mat-oswietlenie'], ['Fotowoltaika i magazyny energii', 'mat-pv'],
    ['Monitoring i alarmy', 'mat-cctv'],
  ]],
  ['Wentylacja i klimatyzacja', 'mat-wentylacja', [
    ['Kanały i anemostaty', 'mat-kanaly'], ['Rekuperatory', 'mat-rekuperatory'],
    ['Klimatyzatory', 'mat-klimatyzatory'],
  ]],
  ['Stolarka otworowa', 'mat-stolarka', [
    ['Okna', 'mat-okna'], ['Drzwi zewnętrzne', 'mat-drzwi-zew'],
    ['Bramy garażowe', 'mat-bramy'], ['Parapety', 'mat-parapety'],
  ]],
  ['Kostka, bruk i ogrodzenia', 'mat-bruk', [
    ['Kostka brukowa', 'mat-kostka'], ['Obrzeża i krawężniki', 'mat-obrzeza'],
    ['Panele i siatki ogrodzeniowe', 'mat-ogrodzenia'], ['Deski tarasowe', 'mat-tarasy'],
  ]],
];

const DEFAULT_FIELDS = [
  ['Szacowany zakres', 'zakres_ogolny', 'textarea', null, null, 'Opisz zakres. Jeśli znasz wymiary — podaj je tutaj', 0],
  ['Powierzchnia lub ilość', 'ilosc_ogolna', 'number', null, null, 'Jeśli znasz — np. m², mb, szt.', 0],
];


/**
 * Słowa, którymi klient naprawdę szuka — rzadko trafia w nazwę z katalogu.
 * "Prąd" zamiast "instalacji elektrycznej", "hydraulik" zamiast "wod-kan",
 * "kafelki" zamiast "płytek". Wyszukiwarka kategorii przeszukuje też te słowa.
 */
const KEYWORDS = {
  'instalacje-elektryczne': 'prąd elektryk elektryka instalacja elektryczna kabel bezpieczniki',
  'elektryka': 'prąd elektryk wymiana instalacji kable gniazdka korki aluminium',
  'elektryka-nowa': 'prąd elektryk nowy dom instalacja od zera',
  'rozdzielnice': 'bezpieczniki skrzynka korki tablica rozdzielcza',
  'oswietlenie': 'lampy led halogeny żyrandol taśmy oświetlenie',
  'gniazda': 'gniazdka kontakty włączniki osprzęt',
  'przylacze-energetyczne': 'prąd na budowę licznik zakład energetyczny tauron enea',
  'ladowarki-ev': 'wallbox ładowarka samochód elektryczny auto elektryczne',
  'awaria-elektryczna': 'wybija korki nie ma prądu zwarcie elektryk na już',
  'pomiary-elektryczne': 'protokół pomiary odbiór instalacji uprawnienia sep',

  'instalacje-sanitarne': 'hydraulik woda kanalizacja ogrzewanie rury instalacja wodna',
  'wod-kan': 'hydraulik rury woda kanalizacja wymiana rur',
  'wod-kan-nowy': 'hydraulik nowy dom rury instalacja wodna od zera',
  'bialy-montaz': 'umywalka sedes wc kabina wanna bateria montaż',
  'ogrzewanie-co': 'kaloryfery grzejniki centralne ogrzewanie piec',
  'ogrzewanie-podlogowe': 'podłogówka ogrzewanie w podłodze pętle rozdzielacz',
  'kotly-gazowe': 'piec gazowy junkers kocioł dwufunkcyjny wymiana pieca',
  'pompy-ciepla': 'pompa ciepła powietrzna gruntowa czyste powietrze wymiana kopciucha',
  'kotly-pellet': 'piec na pellet kocioł na ekogroszek biomasa',
  'kominki': 'kominek koza piec wolnostojący wkład kominkowy',
  'gaz': 'gazownik instalacja gazowa butla przyłącze gazu kuchenka',
  'przylacze-wod-kan': 'przyłącze wody kanalizacja podłączenie do sieci wodociąg',
  'szamba-oczyszczalnie': 'szambo zbiornik na ścieki oczyszczalnia przydomowa',
  'studnie': 'studnia odwiert pompa głębinowa hydrofor woda z własnej studni',
  'drenaz': 'woda w piwnicy odwodnienie drenaż mokra piwnica',
  'awaria-hydrauliczna': 'cieknie przeciek zalanie hydraulik na już rura pękła',
  'udraznianie': 'zatkany odpływ kanalizacja udrażnianie wuko kret',

  'wentylacja-klimatyzacja': 'klima wentylacja rekuperacja chłodzenie powietrze',
  'klimatyzacja': 'klima split klimatyzator chłodzenie mieszkania',
  'serwis-klimatyzacji': 'czyszczenie klimy odgrzybianie uzupełnienie czynnika serwis klima',
  'rekuperacja': 'rekuperator wentylacja mechaniczna z odzyskiem ciepła',
  'wentylacja': 'wywiewy nawiewy wentylacja mechaniczna kratki',
  'czyszczenie-wentylacji': 'czyszczenie kanałów kominiarz przewody wentylacyjne',

  'energia-odnawialna': 'oze fotowoltaika panele słoneczne dotacja mój prąd',
  'fotowoltaika': 'panele fotowoltaiczne pv falownik mój prąd instalacja słoneczna',
  'magazyny-energii': 'bateria magazyn prądu akumulator do fotowoltaiki',
  'kolektory': 'solary kolektory słoneczne ciepła woda ze słońca',
  'audyt-energetyczny': 'termowizja audyt straty ciepła czyste powietrze kamera termowizyjna',
  'termomodernizacja': 'czyste powietrze dotacja ocieplenie i piec kompleksowo',

  'teletechnika': 'internet sieć alarm kamery domofon smart home',
  'siec-lan': 'internet sieć wifi router okablowanie lan skrętka',
  'alarmy': 'alarm czujki satel ochrona antywłamaniowy',
  'monitoring': 'kamery cctv monitoring rejestrator podgląd na telefon',
  'domofony': 'domofon wideodomofon furtka otwieranie bramy',
  'smart-home': 'inteligentny dom automatyka sterowanie z telefonu',
  'anteny': 'antena telewizja satelita dvb-t ustawienie anteny',
  'ppoz': 'czujka dymu przeciwpożarowy sap oddymianie',

  'stolarka': 'okna drzwi bramy rolety parapety stolarka',
  'okna-montaz': 'okna wymiana okien pcv stolarka okienna',
  'drzwi-zewnetrzne': 'drzwi wejściowe antywłamaniowe drzwi do domu',
  'drzwi-wewnetrzne': 'drzwi pokojowe skrzydła ościeżnice',
  'bramy-garazowe': 'brama garażowa segmentowa napęd do bramy',
  'rolety': 'rolety żaluzje moskitiery plisy zasłony zewnętrzne',
  'schody-drewniane': 'schody drewniane balustrada poręcz stopnie',
  'zabudowa-stolarska': 'szafa wnękowa zabudowa na wymiar garderoba',

  'plytki': 'kafelki glazura terakota gres układanie płytek',
  'podlogi': 'panele podłogowe deska winyl wykładzina podłoga',
  'cyklinowanie': 'cyklinowanie parkiet renowacja podłogi lakierowanie',
  'gladzie': 'gładzie tynki wygładzanie ścian szpachlowanie',
  'malowanie-wnetrz': 'malowanie ścian farba odświeżenie mieszkania',
  'wylewki': 'wylewka jastrych posadzka miksokret anhydryt',
  'zabudowa-gk': 'karton gips regipsy ścianki działowe sufit podwieszany',
  'lazienki': 'remont łazienki kafelki prysznic wanna łazienka pod klucz',
  'kuchnie': 'meble kuchenne zabudowa kuchni montaż kuchni',
  'adaptacja-poddasza': 'poddasze strych skosy adaptacja na pokoje',
  'wyburzanie-scian': 'wyburzenie ściany skuwanie otwarcie kuchni na salon',
  'wykonczenie-pod-klucz': 'remont mieszkania pod klucz generalny wykończenie',

  'izolacja-ocieplenie': 'ocieplenie styropian docieplenie termomodernizacja elewacja',
  'tynkowanie-elewacji': 'tynk elewacyjny silikonowy baranek elewacja',
  'malowanie-elewacji': 'malowanie domu z zewnątrz odświeżenie elewacji',
  'rusztowania': 'rusztowanie wynajem rusztowania postawienie rusztowania',

  'pokrycie-dachu': 'dach dachówka blachodachówka krycie dachu dekarz',
  'wiezba-dachowa': 'więźba krokwie konstrukcja dachu ciesielka',
  'remont-dachu': 'przecieka dach naprawa dachu dekarz usterka',
  'dachy-plaskie': 'papa dach płaski membrana stropodach',
  'rynny': 'rynny orynnowanie rury spustowe',
  'ocieplenie-dachu': 'ocieplenie poddasza wełna na poddaszu piana pur',
  'okna-dachowe': 'okno dachowe velux wyłaz na dach',
  'odgromowka': 'piorunochron instalacja odgromowa uziemienie',

  'bruk-kostka': 'kostka brukowa podjazd chodnik brukarz układanie kostki',
  'ogrodzenia': 'płot ogrodzenie panele siatka przęsła',
  'bramy': 'brama wjazdowa przesuwna automatyka do bramy',
  'tarasy-drewniane': 'taras deska kompozytowa taras z drewna',
  'tarasy-betonowe': 'taras betonowy schody zewnętrzne płytki mrozoodporne',
  'altany': 'altana wiata carport zadaszenie pergola',
  'nawadnianie': 'zraszacze nawadnianie ogrodu podlewanie automatyczne',
  'ogrody': 'trawnik ogród nasadzenia zieleń ogrodnik',
  'wycinka-drzew': 'wycinka drzewa karczowanie ścinanie drzew pielęgnacja',
  'baseny': 'basen oczko wodne staw jacuzzi',
  'mury-oporowe': 'mur oporowy skarpa palisada gabiony',

  'roboty-ziemne': 'koparka wykop niwelacja wyrównanie terenu',
  'wyburzenia': 'rozbiórka wyburzenie skuwanie demontaż',
  'fundamenty': 'ławy fundamentowe płyta fundamentowa wykop pod dom',
  'hydroizolacje': 'izolacja przeciwwilgociowa papa na fundament mokra piwnica',
  'murowanie': 'murarz ściany pustak bloczki stawianie ścian',
  'stan-surowy': 'budowa domu stan surowy ekipa budowlana sso',
  'domy-szkieletowe': 'dom szkieletowy drewniany modułowy kanadyjczyk',
  'kominy': 'komin wkład kominowy kominiarz przewód kominowy',

  'montaz-mebli': 'składanie mebli ikea szafa montaż mebli',
  'montaz-agd': 'podłączenie pralki zmywarki płyty indukcyjnej okapu',
  'wieszanie': 'powieszenie telewizora karnisze lustro półki wiercenie',
  'drobne-naprawy': 'złota rączka usterka naprawa fachowiec od wszystkiego',
  'drobne-hydrauliczne': 'cieknie kran syfon spłuczka drobna hydraulika',
  'drobne-elektryczne': 'wymiana gniazdka lampy włącznika drobna elektryka',
  'zlota-raczka': 'złota rączka mąż na godziny drobne prace fachowiec',
  'sprzatanie': 'sprzątanie po remoncie mycie okien porządki',
  'wywoz-gruzu': 'gruz kontener big bag wywóz odpadów',
  'transport': 'przeprowadzka transport mebli bus z kierowcą',

  'dokumentacja-nadzor': 'projekt kierownik budowy geodeta odbiór kosztorys',
  'projekt-domu': 'projekt domu adaptacja projektu architekt',
  'kierownik-budowy': 'kierownik budowy inspektor nadzoru dziennik budowy',
  'odbior-mieszkania': 'odbiór mieszkania od dewelopera usterki protokół',
  'geodeta': 'geodeta mapa wytyczenie inwentaryzacja granice działki',
  'swiadectwo-energetyczne': 'świadectwo energetyczne certyfikat do sprzedaży mieszkania',
  'kosztorys': 'kosztorys do kredytu wycena budowy przedmiar',
  'ekspertyza': 'ekspertyza opinia techniczna pęknięcie ściany rzeczoznawca',
};

module.exports = { WORK_TREE, MATERIAL_TREE, DEFAULT_FIELDS, KEYWORDS };
