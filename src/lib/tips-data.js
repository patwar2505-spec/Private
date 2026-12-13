'use strict';
/**
 * Podpowiedzi pokazywane klientowi przy wystawianiu zlecenia.
 * Klucz = slug kategorii. Kategoria bez własnego wpisu dziedziczy podpowiedzi po kategorii nadrzędnej.
 *
 * measure  — co zmierzyć i podać, żeby wycena była wiarygodna
 * photo    — jakie zdjęcia zrobić
 * question — o co wykonawcy pytają najczęściej, więc lepiej napisać to od razu
 * warning  — na co uważać przy porównywaniu ofert
 * template — wzór opisu do wstawienia jednym kliknięciem
 */
module.exports = {
  // ---------------- KATEGORIE GŁÓWNE ----------------
  'budowa-od-podstaw': {
    measure: [
      'Powierzchnia zabudowy i powierzchnia użytkowa z projektu',
      'Liczba kondygnacji i rodzaj stropu',
      'Czy działka ma dostęp dla betonowozu i dźwigu',
    ],
    photo: ['Cała działka z czterech stron', 'Droga dojazdowa', 'Strona z projektu z rzutem i przekrojem'],
    question: [
      'Czy jest prawomocne pozwolenie na budowę i dziennik budowy',
      'Czy działka ma wodę i prąd na czas budowy',
      'Czy teren jest zniwelowany i czy był robiony wykop próbny',
      'Kto zapewnia kierownika budowy i geodetę',
    ],
    warning: [
      'Wycena bez projektu jest tylko wstępna — przy stanie surowym różnice sięgają kilkudziesięciu procent',
      'Sprawdź, czy w cenie jest wynajem sprzętu, czy to osobna pozycja',
    ],
    template:
      'Działka: [miejscowość], powierzchnia [___] m², dojazd [utwardzony / gruntowy].\n' +
      'Projekt: [gotowy / indywidualny], pozwolenie na budowę [jest / w trakcie].\n' +
      'Budynek: [parterowy / z poddaszem], powierzchnia zabudowy [___] m².\n' +
      'Zakres, którego dotyczy zlecenie: [np. ławy fundamentowe i ściany fundamentowe].\n' +
      'Media na działce: [prąd / woda / brak].\n' +
      'Planowany start prac: [___].',
  },

  dachy: {
    measure: [
      'Powierzchnia połaci w m² (z projektu albo z obmiaru)',
      'Kąt nachylenia i kształt dachu (dwuspadowy, kopertowy, wielospadowy)',
      'Wysokość okapu nad gruntem — decyduje o rusztowaniu',
      'Liczba okien dachowych, kominów i lukarn',
    ],
    photo: [
      'Cały dach z ziemi, z każdej strony budynku',
      'Zbliżenie na kominy i obróbki',
      'Wnętrze poddasza albo strychu, żeby było widać więźbę',
      'Miejsca przecieków i zacieków, jeśli są',
    ],
    question: [
      'Czy dach jest kryty po raz pierwszy, czy to wymiana pokrycia',
      'Czy więźba jest sprawna i czy wymaga wzmocnienia',
      'Czy w zakresie jest rozbiórka i wywóz starego pokrycia',
      'Czy poddasze jest albo będzie ocieplone i użytkowe',
    ],
    warning: [
      'Przy wymianie pokrycia prawdziwy stan więźby widać dopiero po zdjęciu dachówki — poproś o zapis, co się stanie z ceną, jeśli trzeba będzie wymienić krokwie',
      'Rusztowanie i wywóz gruzu to częste pozycje poza ceną podstawową',
      'Sprawdź, czy w cenie są obróbki blacharskie, membrana i łaty, czy tylko sama dachówka',
    ],
    template:
      'Budynek: [dom jednorodzinny / garaż / gospodarczy], [parterowy / z poddaszem].\n' +
      'Dach: [dwuspadowy / kopertowy], powierzchnia ok. [___] m², nachylenie ok. [___] stopni.\n' +
      'Obecne pokrycie: [dachówka / blacha / papa / brak — nowy budynek], wiek ok. [___] lat.\n' +
      'Zakres: [wymiana pokrycia / nowe pokrycie / naprawa], w tym [rynny / obróbki / okna dachowe].\n' +
      'Stan więźby: [dobry / nieznany / widoczne uszkodzenia].\n' +
      'Rozbiórka i wywóz starego pokrycia: [tak / nie].\n' +
      'Termin: [___].',
  },

  'elewacje-i-ocieplenia': {
    measure: [
      'Powierzchnia ścian w m² — obwód budynku razy wysokość',
      'Powierzchnia okien i drzwi, która zostanie odjęta',
      'Liczba kondygnacji i wysokość do okapu — od tego zależy rusztowanie',
      'Grubość i rodzaj izolacji, jeśli już wiesz',
    ],
    photo: [
      'Każda ściana budynku w całości, z odległości',
      'Zbliżenie na cokół i opaskę wokół domu',
      'Parapety, rury spustowe i wszystko, co trzeba będzie zdemontować',
      'Miejsca z pęknięciami, odparzeniami albo zagrzybieniem',
    ],
    question: [
      'Z czego są ściany (pustak, cegła, beton komórkowy) i czy były już ocieplane',
      'Czy jest utwardzony teren pod rusztowanie i dostęp dookoła budynku',
      'Czy w zakresie jest demontaż parapetów, rynien i lamp',
      'Jaki tynk końcowy i jaka kolorystyka',
    ],
    warning: [
      'Porównuj oferty przy tej samej grubości i tym samym rodzaju izolacji — 15 cm styropianu grafitowego to inny koszt niż 10 cm zwykłego',
      'Rusztowanie potrafi być osobną pozycją — sprawdź, czy jest w cenie',
      'Dopytaj, czy cena obejmuje siatkę, kołki, narożniki i podkład pod tynk',
    ],
    template:
      'Budynek: [dom jednorodzinny], [parterowy / piętrowy], rok budowy ok. [___].\n' +
      'Ściany: [pustak ceramiczny / beton komórkowy / cegła], obecnie [nieocieplone / ocieplone ___ cm].\n' +
      'Powierzchnia ścian ok. [___] m², otwory okienne i drzwiowe ok. [___] m².\n' +
      'Planowana izolacja: [styropian / wełna], grubość [___] cm.\n' +
      'Tynk końcowy: [silikonowy / akrylowy / do ustalenia], kolor [___].\n' +
      'Dostęp dookoła budynku pod rusztowanie: [jest / utrudniony od strony ___].\n' +
      'Termin: [___].',
  },

  'remonty-i-wykonczenia': {
    measure: [
      'Powierzchnia podłogi każdego pomieszczenia w m²',
      'Powierzchnia ścian i sufitów, jeśli zakres ich dotyczy',
      'Wysokość pomieszczeń',
      'Liczba drzwi, okien i gniazdek, jeśli mają być wymieniane',
    ],
    photo: [
      'Każde pomieszczenie z dwóch przeciwległych narożników',
      'Podłoga i stan ścian z bliska',
      'Miejsca wymagające poprawek: pęknięcia, wilgoć, stare instalacje',
      'Rzut mieszkania albo odręczny szkic z wymiarami',
    ],
    question: [
      'Czy mieszkanie jest puste, czy prace idą przy zamieszkanych pomieszczeniach',
      'Czy jest winda i na którym piętrze (wpływa na wynoszenie gruzu)',
      'Kto kupuje materiały wykończeniowe',
      'Czy w zakresie jest demontaż starych warstw i wywóz gruzu',
    ],
    warning: [
      'Wykończenie „pod klucz" u każdego wykonawcy znaczy coś innego — poproś o rozpisanie, co wchodzi w zakres',
      'Sprawdź, czy w cenie jest przygotowanie podłoża; na nim najczęściej powstaje różnica w cenie',
      'Zabezpieczenie okien, drzwi i podłóg to realny koszt — dopytaj, czy jest uwzględnione',
    ],
    template:
      'Lokal: [mieszkanie / dom], powierzchnia [___] m², piętro [___], winda [jest / brak].\n' +
      'Pomieszczenia objęte zleceniem: [np. salon 24 m², kuchnia 9 m², łazienka 6 m²].\n' +
      'Zakres: [np. gładzie, malowanie, panele, listwy].\n' +
      'Stan obecny: [po starym remoncie / stan deweloperski / do wyburzenia].\n' +
      'Materiały kupuje: [ja / wykonawca].\n' +
      'Lokal w czasie prac: [pusty / zamieszkany].\n' +
      'Termin: [___].',
  },

  'instalacje-i-przylacza': {
    measure: [
      'Powierzchnia lokalu i liczba pomieszczeń',
      'Liczba punktów: gniazdka, włączniki, oświetlenie, grzejniki, odpływy',
      'Długość trasy, jeśli chodzi o przyłącze — od budynku do granicy działki',
    ],
    photo: [
      'Rozdzielnica albo miejsce, gdzie ma stanąć',
      'Miejsce przyłącza, licznika, pieca lub skrzynki',
      'Pomieszczenia, w których będą prowadzone instalacje',
      'Rzut z zaznaczonymi punktami — nawet odręczny szkic bardzo pomaga',
    ],
    question: [
      'Czy to nowa instalacja, wymiana, czy rozbudowa istniejącej',
      'Czy ściany są już otynkowane (bruzdowanie w gotowych tynkach to inny koszt)',
      'Czy potrzebny jest projekt i odbiór z protokołem',
      'Jaka moc przyłącza i czy planowana jest fotowoltaika albo pompa ciepła',
    ],
    warning: [
      'Przy instalacjach licz się z koniecznością protokołu i pomiarów — sprawdź, czy są w cenie',
      'Przyłącze gazowe i elektryczne wymaga uzgodnień z zakładem; to osobny czas i koszt',
      'Rozpisz liczbę punktów, bo większość wykonawców liczy właśnie od punktu',
    ],
    template:
      'Lokal: [dom / mieszkanie], powierzchnia [___] m², [nowy budynek / remont].\n' +
      'Zakres: [np. nowa instalacja elektryczna z rozdzielnicą].\n' +
      'Liczba punktów: gniazdka [___], włączniki [___], oświetlenie [___].\n' +
      'Stan ścian: [surowe / otynkowane / wykończone].\n' +
      'Potrzebny projekt i protokół pomiarów: [tak / nie / nie wiem].\n' +
      'Dodatkowo planowane: [fotowoltaika / pompa ciepła / ładowarka do auta / brak].\n' +
      'Termin: [___].',
  },

  'prace-wokol-domu': {
    measure: [
      'Powierzchnia w m² albo długość w metrach bieżących',
      'Różnica poziomów terenu i spadki',
      'Szerokość wjazdu i dostęp dla maszyn',
    ],
    photo: [
      'Cały teren objęty pracami, z kilku stron',
      'Granice działki i punkty odniesienia (ogrodzenie, budynek, studzienki)',
      'Stan podłoża: trawa, piach, stary beton',
    ],
    question: [
      'Co jest pod spodem — ziemia, stary beton, czy trzeba wybrać grunt',
      'Jakie obciążenie przewidujesz: tylko piesi, auto osobowe, czy ciężarowe',
      'Czy potrzebne jest odwodnienie i gdzie ma odchodzić woda',
      'Czy w zakresie jest wywóz urobku',
    ],
    warning: [
      'Przy kostce różnicę w cenie robi podbudowa — porównuj oferty przy tej samej grubości warstw',
      'Wywóz ziemi i gruzu bywa osobną pozycją i potrafi mocno podbić koszt',
      'Dopytaj o obrzeża, odwodnienie liniowe i zagęszczanie — to one decydują o trwałości',
    ],
    template:
      'Teren: [podjazd / taras / ścieżka / ogrodzenie] przy [domu jednorodzinnym].\n' +
      'Powierzchnia ok. [___] m² / długość ok. [___] mb.\n' +
      'Podłoże obecnie: [trawa / piach / stary beton / kostka do zerwania].\n' +
      'Przewidywane obciążenie: [piesi / auto osobowe / dostawcze].\n' +
      'Materiał: [kostka betonowa / granit / płyty], kolor [___].\n' +
      'Odwodnienie: [potrzebne / nie / do ustalenia].\n' +
      'Dojazd dla maszyn: [jest / wąski / brak].\n' +
      'Termin: [___].',
  },

  'drobne-prace': {
    measure: [
      'Liczba elementów do zrobienia',
      'Wymiary mebla albo elementu, jeśli to montaż',
      'Rodzaj ściany: beton, cegła, płyta gipsowo-kartonowa — od tego zależą kotwy',
    ],
    photo: ['Miejsce, w którym ma być wykonana praca', 'Element do zamontowania albo naprawy', 'Zbliżenie na usterkę'],
    question: [
      'Czy masz już materiał i narzędzia, czy wykonawca przywozi swoje',
      'Na którym piętrze i czy jest winda',
      'Czy prace mogą być po godzinach albo w weekend',
    ],
    warning: [
      'Przy drobnicy wykonawcy często mają stawkę minimalną za dojazd — warto zebrać kilka prac w jedno zlecenie',
      'Podaj rodzaj ściany, bo montaż w płycie gipsowej wymaga innych kotew niż w betonie',
    ],
    template:
      'Miejsce: [mieszkanie / dom], piętro [___], winda [jest / brak].\n' +
      'Do zrobienia:\n' +
      '1. [np. montaż szafy 2,4 m z IKEA, elementy rozpakowane]\n' +
      '2. [np. powieszenie 3 półek na ścianie z cegły]\n' +
      '3. [np. regulacja dwóch drzwi wewnętrznych]\n' +
      'Materiały i okucia: [mam / potrzebuję]\n' +
      'Dogodny termin: [___].',
  },

  // ---------------- WYBRANE PODKATEGORIE ----------------
  fundamenty: {
    measure: [
      'Powierzchnia zabudowy w m² i obwód ław w metrach',
      'Głębokość posadowienia z projektu',
      'Rodzaj gruntu, jeśli były robione badania geotechniczne',
    ],
    photo: ['Działka z zaznaczonym miejscem budowy', 'Droga dojazdowa dla betonowozu', 'Strona projektu z rzutem fundamentów'],
    question: [
      'Czy jest projekt i badania gruntu',
      'Czy teren jest zniwelowany i wytyczony przez geodetę',
      'Czy w zakresie są wykopy, zbrojenie, izolacja przeciwwilgociowa i zasypka',
      'Czy na działce jest woda i prąd',
    ],
    warning: [
      'Bez badań gruntu każda wycena jest warunkowa — na gruncie słabonośnym koszt rośnie skokowo',
      'Sprawdź, czy beton i stal są w cenie, czy wykonawca podaje tylko robociznę',
    ],
  },

  'pokrycie-dachu': {
    measure: [
      'Powierzchnia połaci w m² i kąt nachylenia',
      'Długość kalenicy, okapu i koszy',
      'Liczba kominów, okien dachowych i wyłazów',
    ],
    photo: ['Dach z czterech stron', 'Kominy i miejsca styku z murem', 'Stan rynien i obróbek', 'Poddasze od środka'],
    question: [
      'Rodzaj pokrycia i producent, jeśli już wybrany',
      'Czy więźba była sprawdzana przez fachowca',
      'Czy w zakresie jest membrana, łaty i kontrłaty',
      'Czy potrzebne są nowe rynny',
    ],
    warning: [
      'Przy wymianie pokrycia poproś o zapis, co z ceną, jeśli po zdjęciu dachówki okaże się, że krokwie wymagają wymiany',
      'Dachówka ceramiczna waży ok. 45 kg/m², blachodachówka ok. 5 kg/m² — przy wymianie z lekkiego na ciężkie więźba może wymagać wzmocnienia',
    ],
  },

  'izolacja-ocieplenie': {
    measure: [
      'Powierzchnia ścian: obwód budynku razy wysokość',
      'Powierzchnia otworów do odjęcia',
      'Wysokość budynku i liczba kondygnacji',
      'Planowana grubość izolacji w cm',
    ],
    photo: ['Wszystkie ściany w całości', 'Cokół i opaska', 'Parapety i elementy do demontażu', 'Pęknięcia i zawilgocenia'],
    question: [
      'Z czego są ściany i czy były wcześniej ocieplane',
      'Czy jest dostęp dookoła budynku pod rusztowanie',
      'Czy w zakresie jest demontaż i ponowny montaż parapetów oraz rynien',
      'Jaki tynk końcowy i jaki kolor',
    ],
    warning: [
      'Zapytaj wprost, czy w cenie jest rusztowanie — to często osobna pozycja rzędu kilku tysięcy złotych',
      'Porównuj oferty przy tej samej grubości i tym samym rodzaju izolacji',
      'Zwróć uwagę na zapas materiału w rozpisce — 5% na docinki to norma, 20% to sygnał do rozmowy',
    ],
  },

  lazienki: {
    measure: [
      'Powierzchnia podłogi i wysokość pomieszczenia',
      'Powierzchnia płytek na ścianach (obwód razy wysokość płytkowania)',
      'Wymiary wanny, kabiny i mebli, jeśli już wybrane',
    ],
    photo: ['Cała łazienka z każdego narożnika', 'Obecne punkty wod-kan', 'Pion kanalizacyjny', 'Rzut z wymiarami, choćby odręczny'],
    question: [
      'Czy instalacje zostają na miejscu, czy będą przenoszone',
      'Czy w zakresie jest skucie starych płytek i wywóz gruzu',
      'Czy jest potrzebna hydroizolacja pod płytkami',
      'Kto kupuje płytki, armaturę i ceramikę',
    ],
    warning: [
      'Przenoszenie pionu albo odpływu potrafi podwoić koszt instalacji — ustal to przed wyceną',
      'Płytki o formacie powyżej 60×60 cm i mozaiki są liczone drożej za m²',
      'Dopytaj o hydroizolację pod kabiną — oszczędność tutaj kończy się zalaniem sąsiada',
    ],
  },

  'malowanie-wnetrz': {
    measure: [
      'Powierzchnia ścian i sufitów w m² (obwód razy wysokość plus podłoga)',
      'Liczba pomieszczeń i liczba warstw',
      'Wysokość pomieszczeń — powyżej 3 m potrzebne są podesty',
    ],
    photo: ['Każde pomieszczenie', 'Stan ścian z bliska', 'Miejsca po zaciekach, pęknięcia, stare tapety'],
    question: [
      'Czy ściany są już przygotowane, czy wymagają gładzi i gruntowania',
      'Czy w pomieszczeniach zostają meble',
      'Jaka farba i czy kolor jest wybrany',
      'Czy malowane są też sufity, drzwi i grzejniki',
    ],
    warning: [
      'Główna różnica w cenie to przygotowanie podłoża, nie samo malowanie — porównuj zakres, nie tylko cenę za m²',
      'Zabezpieczenie mebli i podłóg bywa osobną pozycją',
    ],
  },

  'bruk-kostka': {
    measure: [
      'Powierzchnia do ułożenia w m²',
      'Długość obrzeży w metrach bieżących',
      'Różnica poziomów i kierunek spadku',
    ],
    photo: ['Cały teren z kilku stron', 'Granice i punkty odniesienia', 'Stan podłoża', 'Studzienki i odpływy w obrębie prac'],
    question: [
      'Jakie obciążenie: piesi, auto osobowe czy dostawcze',
      'Co jest pod spodem i ile ziemi trzeba wybrać',
      'Czy potrzebne jest odwodnienie liniowe',
      'Czy w zakresie jest wywóz urobku',
    ],
    warning: [
      'Grubość podbudowy decyduje o trwałości i o cenie — pod auto to zwykle 20–30 cm kruszywa, pod ścieżkę mniej',
      'Zapytaj o zagęszczanie warstwami; pominięcie tego kroku widać po pierwszej zimie',
      'Wywóz ziemi liczony jest na kursy — przy większych powierzchniach to osobna, spora pozycja',
    ],
  },

  ogrodzenia: {
    measure: [
      'Długość ogrodzenia w metrach bieżących',
      'Wysokość przęseł',
      'Liczba bram i furtek oraz ich szerokość',
      'Różnica poziomów terenu wzdłuż ogrodzenia',
    ],
    photo: ['Przebieg granicy z obu stron', 'Miejsca na bramę i furtkę', 'Teren pod ogrodzeniem — spadki i przeszkody'],
    question: [
      'Rodzaj ogrodzenia: panelowe, siatka, murowane, drewniane',
      'Czy potrzebna jest podmurówka i jaka',
      'Czy brama ma być automatyczna i czy jest doprowadzony prąd',
      'Czy granica jest wytyczona przez geodetę',
    ],
    warning: [
      'Automatyka do bramy to osobny koszt rzędu kilku tysięcy złotych — ustal, czy jest w ofercie',
      'Przy spadku terenu ogrodzenie schodkuje się, co zwiększa liczbę słupków i koszt',
      'Upewnij się co do przebiegu granicy, zanim ktokolwiek wkopie pierwszy słupek',
    ],
  },

  elektryka: {
    measure: [
      'Powierzchnia lokalu i liczba pomieszczeń',
      'Liczba punktów: gniazdka, włączniki, oświetlenie',
      'Liczba obwodów i planowana moc przyłącza',
    ],
    photo: ['Rozdzielnica lub miejsce na nią', 'Licznik i przyłącze', 'Pomieszczenia objęte pracami', 'Rzut z zaznaczonymi punktami'],
    question: [
      'Nowa instalacja, wymiana czy rozbudowa',
      'Czy ściany są surowe, czy wykończone',
      'Czy potrzebny jest protokół pomiarów',
      'Czy planujesz fotowoltaikę, pompę ciepła albo ładowarkę do auta',
    ],
    warning: [
      'Elektrycy wyceniają od punktu — podaj ich liczbę, inaczej dostaniesz same widełki',
      'Bruzdowanie w gotowych tynkach kosztuje więcej niż w stanie surowym',
      'Pomiary i protokół powinny być w ofercie; bez nich odbiór instalacji jest problematyczny',
    ],
  },

  podlogi: {
    measure: [
      'Powierzchnia w m² każdego pomieszczenia',
      'Długość listew przypodłogowych w metrach bieżących',
      'Odchyłka poziomu podłogi — przyłóż poziomnicę i zmierz prześwit',
    ],
    photo: ['Podłoga w każdym pomieszczeniu', 'Progi i przejścia między pomieszczeniami', 'Miejsca uszkodzeń i nierówności'],
    question: [
      'Co jest na podłodze teraz i czy trzeba to zdjąć',
      'Czy podłoże wymaga wyrównania albo wylewki',
      'Czy jest ogrzewanie podłogowe',
      'Kto kupuje panele, podkład i listwy',
    ],
    warning: [
      'Wylewka samopoziomująca to osobna pozycja i kilka dni schnięcia — uwzględnij to w terminie',
      'Przy ogrzewaniu podłogowym nie każdy panel się nadaje; podaj tę informację od razu',
    ],
  },

  'montaz-mebli': {
    measure: ['Liczba mebli i ich wymiary', 'Czy elementy są rozpakowane i kompletne', 'Rodzaj ściany przy meblach wiszących'],
    photo: ['Pomieszczenie, w którym staną meble', 'Opakowania z nazwą modelu', 'Ściana do zawieszenia'],
    question: [
      'Czy instrukcje i okucia są kompletne',
      'Czy trzeba wynieść stare meble',
      'Na którym piętrze i czy jest winda',
    ],
    warning: [
      'Montaż mebli na wymiar i docinanie blatów to inna stawka niż składanie gotowych paczek',
      'Przy meblach wiszących rodzaj ściany jest kluczowy — w płycie gipsowej potrzebne są specjalne kotwy',
    ],
  },

  'drobne-naprawy': {
    measure: ['Liczba usterek', 'Wymiary uszkodzonego elementu'],
    photo: ['Zbliżenie na każdą usterkę', 'Szerszy kadr, żeby było widać kontekst'],
    question: ['Od kiedy występuje usterka', 'Czy coś było już naprawiane', 'Czy masz materiał na miejscu'],
    warning: [
      'Zbierz kilka drobnych prac w jedno zlecenie — przy jednym dojeździe wychodzi taniej niż osobno',
      'Dołącz zdjęcie z bliska i z daleka; bez tego wykonawca poda tylko szerokie widełki',
    ],
  },

  'ogrzewanie-co': {
    measure: [
      'Powierzchnia ogrzewana w m² i liczba pomieszczeń',
      'Liczba grzejników albo pętli ogrzewania podłogowego',
      'Rok budowy i stan ocieplenia budynku',
    ],
    photo: ['Kotłownia i obecne źródło ciepła', 'Rozdzielacz, jeśli jest', 'Grzejniki', 'Komin i miejsce na zasobnik'],
    question: [
      'Jakie jest obecne źródło ciepła i co ma je zastąpić',
      'Czy budynek jest ocieplony',
      'Czy jest instalacja gazowa albo odpowiednia moc przyłącza elektrycznego',
      'Czy potrzebny jest projekt i audyt pod dofinansowanie',
    ],
    warning: [
      'Wycena bez obliczenia zapotrzebowania na ciepło jest zgadywaniem — dla pompy ciepła to podstawa',
      'Sprawdź, czy w cenie jest rozruch, regulacja i dokumentacja do gwarancji',
    ],
  },

  gladzie: {
    measure: ['Powierzchnia ścian i sufitów w m²', 'Liczba warstw i stan podłoża', 'Wysokość pomieszczeń'],
    photo: ['Ściany z bliska pod światło — widać wtedy nierówności', 'Każde pomieszczenie w całości', 'Pęknięcia i ubytki'],
    question: [
      'Czy ściany są po tynku, czy po starych gładziach',
      'Czy trzeba usuwać tapety albo starą farbę',
      'Czy w zakresie jest gruntowanie i szlifowanie',
    ],
    warning: [
      'Szlifowanie generuje ogromną ilość pyłu — dopytaj, czy wykonawca pracuje ze szlifierką z odciągiem',
      'Gładź na gładź nie zawsze wyjdzie — przy mocno zniszczonych ścianach tańsze bywa skucie i tynk',
    ],
  },
};
