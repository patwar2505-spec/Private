# Wdrożenie, etapy i koszty

> Kwoty w tym dokumencie są **orientacyjne**. Ceny usług zewnętrznych sprawdzaj u dostawcy przed
> podpisaniem umowy — zmieniają się i zależą od ruchu oraz ilości danych. Nakład pracy podany jest
> w dniach roboczych, żeby dało się go przeliczyć na dowolną stawkę.

## 1. Co już jest

Etap 2 ze specyfikacji jest zrealizowany jako działająca aplikacja: trzy role, ogłoszenia z polami
zależnymi od kategorii, obszar działania liczony w linii prostej, katalog wykonawców z zaproszeniami,
wyceny prac i materiałów z rozpiską, porównanie, akceptacja z ujawnieniem kontaktu, odrzucenia z powodem,
opinie, panel administratora. Siedem scenariuszy odbioru z punktu 14 przechodzi automatycznie.

Czego brakuje do produkcji: środowisko w chmurze, domena, poczta transakcyjna, osadzona mapa,
treści regulaminu i polityki prywatności, kopie zapasowe i monitorowanie.

## 2. Architektura docelowa

| Warstwa | Teraz | Produkcyjnie |
|---|---|---|
| Aplikacja | Node.js + Express, widoki po stronie serwera | bez zmian, w kontenerze |
| Baza | SQLite (plik) | PostgreSQL — schemat przenosi się bez zmian w logice |
| Zdjęcia | katalog `uploads/` | magazyn obiektowy (S3) + ten sam kontroler uprawnień |
| Sesje | tabela w bazie | bez zmian |
| Mapy | link do OpenStreetMap | osadzona mapa z zaznaczonym promieniem |
| Poczta | brak | dostawca poczty transakcyjnej |

Wspólne konta i dane dla strony WWW i przyszłej aplikacji mobilnej wynikają z tej architektury:
aplikacja mobilna korzysta z tej samej bazy i tych samych reguł uprawnień przez API.

## 3. Koszty miesięczne usług

| Pozycja | Orientacyjny koszt / mies. | Uwagi |
|---|---|---|
| Domena `.pl` | 8–15 zł | rozliczana rocznie, ok. 100–180 zł/rok |
| Hosting aplikacji | 40–120 zł | mały VPS lub platforma typu PaaS; start od najmniejszej instancji |
| Baza PostgreSQL | 0–100 zł | na początek na tym samym serwerze, potem usługa zarządzana |
| Przechowywanie zdjęć | 5–40 zł | zależy od liczby ogłoszeń; ok. 2 zł za 10 GB + transfer |
| Kopie zapasowe | 10–30 zł | codzienne, retencja 30 dni, trzymane poza serwerem aplikacji |
| Monitorowanie błędów | 0–80 zł | darmowy plan wystarcza na start |
| Poczta transakcyjna | 0–60 zł | darmowy próg zwykle do kilku tysięcy wiadomości miesięcznie |
| Mapy | 0–100 zł | OpenStreetMap bez opłat; usługa komercyjna płatna od progu zapytań |
| Certyfikat SSL | 0 zł | Let's Encrypt |
| **Razem na start** | **ok. 70–200 zł** | przy małym ruchu, bez planów komercyjnych |
| **Razem przy większym ruchu** | **ok. 300–600 zł** | baza zarządzana, płatne monitorowanie, większy transfer |

## 4. Etapy i nakład pracy

| Etap | Zakres | Nakład | Status |
|---|---|---|---|
| 1 | Makiety i projekt ekranów, kategorie, pola formularzy, zasady widoczności | 5–8 dni | **zrealizowane** — projekt powstał od razu w działających ekranach |
| 2 | Działająca responsywna strona WWW z trzema rolami, mapą, katalogiem, zaproszeniami, wycenami, ocenami, akceptacją i odrzucaniem | 20–30 dni | **zrealizowane** w zakresie opisanym w `01-zakres-i-status.md` |
| 3 | Testy, uruchomienie w chmurze, domena, kopie zapasowe, monitorowanie, treści prawne, bezpłatny start | 6–10 dni | do wykonania |
| 4 | Aplikacja mobilna (wspólne konta i dane), push, obsługa większych inwestycji z etapami | 25–40 dni | do wykonania |

### Etap 3 — co konkretnie

1. Przeniesienie bazy na PostgreSQL i zdjęć na magazyn obiektowy (1–2 dni).
2. Konteneryzacja i uruchomienie środowiska testowego (1–2 dni).
3. Domena, SSL, środowisko produkcyjne, kopie zapasowe, monitorowanie (1–2 dni).
4. Poczta transakcyjna: potwierdzenie rejestracji, reset hasła, powiadomienia o ofertach (1–2 dni).
5. Osadzona mapa z promieniem w ustawieniach obszaru (1 dzień).
6. Treści regulaminu i polityki prywatności — po stronie prawnika, wdrożenie 0,5 dnia.
7. Testy na środowisku testowym i odbiór wg punktu 14 (1 dzień).

### Etap 4 — aplikacja mobilna

Wspólne konta i dane oznaczają wystawienie API nad istniejącą logiką (ok. 5 dni) plus aplikacja
na iOS i Android. Jedna aplikacja w technologii wieloplatformowej to 20–35 dni; dwie natywne
to mniej więcej podwojenie tego nakładu. Doliczyć trzeba konta deweloperskie: Apple ok. 420 zł/rok,
Google jednorazowo ok. 100 zł.

## 5. Wymaga odrębnej wyceny

- Powiadomienia e-mail i push (projekt treści, kolejka wysyłki, preferencje, wypisanie się).
- Osadzona mapa z rysowaniem promienia i wyborem punktu z mapy zamiast listy miejscowości.
- Słownik wszystkich miejscowości w Polsce lub geokodowanie adresów (teraz 29 miast; pełna baza
  TERYT albo usługa geokodowania).
- Obsługa dużych inwestycji: jedno zlecenie „Budowa domu” z osobnymi ofertami na fundamenty,
  murowanie i dach oraz harmonogramem etapów.
- Czat między klientem a oferentem przed akceptacją.
- Weryfikacja firm (NIP, REGON, ubezpieczenie OC).
- Płatności, prowizje i faktury — platforma startuje jako bezpłatna, więc poza zakresem.
- Eksport wyceny do PDF.
- Panel analityczny i raporty dla administratora.
- Wersje językowe.
- Zgodność z WCAG na poziomie audytu zewnętrznego.
- Regulamin i polityka prywatności — treść prawna.

## 6. Przekazanie projektu

Na koniec etapu 3 przekazywane są:

- **Kod źródłowy** — całe repozytorium wraz z historią zmian; prawa majątkowe przechodzą na zamawiającego.
- **Dostęp do hostingu i bazy** — konta zakładane na dane zamawiającego, wykonawca dostaje dostęp roboczy.
- **Dostęp do panelu administratora** — konto administratora po stronie zamawiającego.
- **Instrukcja wdrożenia** — krok po kroku, od czystego serwera do działającej aplikacji.
- **Dokumentacja kopii zapasowych** — co, gdzie, jak często i jak odtworzyć (z przećwiczonym odtworzeniem).
- **Domena i konta usług produkcyjnych** — zakładane i opłacane przez zamawiającego, pod jego kontrolą.

## 7. Założenia i ryzyka

- Ceny usług sprawdzone orientacyjnie — przed umową potwierdzić u dostawców.
- Nakład pracy zakłada jedną osobę i brak przestojów po stronie decyzyjnej.
- Treści prawne (regulamin, polityka prywatności) są po stronie zamawiającego lub jego prawnika.
- Słownik 29 miejscowości wystarcza do uruchomienia pilota w regionie; ogólnopolski start wymaga
  pełnej bazy miejscowości — pozycja do odrębnej wyceny.
- Przy bezpłatnym starcie dla wszystkich trzech grup trzeba liczyć się z nadużyciami (fałszywe
  ogłoszenia, spam ofertowy) — panel moderacji jest, ale reguły limitowania to osobny temat.
