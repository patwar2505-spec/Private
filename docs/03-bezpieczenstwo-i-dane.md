# Ochrona danych, dostęp i usuwanie kont

## 1. Zasada główna

Zlecenie nie jest nikomu wysyłane. Jest wystawione na platformie i widoczne po zalogowaniu dla kont
tej roli, której dotyczy. Dopasowanie po kategorii i promieniu służy powiadomieniom i domyślnemu
widokowi, nie kontroli dostępu. Chronione są natomiast dane prywatne: adres, kontakt i treść ofert.


Każda operacja jest autoryzowana **na serwerze**, na podstawie sesji konta — nigdy na podstawie tego,
co pokazuje interfejs. Bezpośrednie wejście pod link do cudzej wyceny, chronionego zdjęcia albo danych
kontaktowych kończy się odmową dostępu. Wszystkie reguły są w jednym pliku `src/lib/access.js`,
żeby dało się je przejrzeć i przetestować w całości.

## 2. Kto co widzi

| Dane | Kto ma dostęp |
|---|---|
| Ogłoszenie (treść, zdjęcia, wymiary) | autor; **każdy zalogowany wykonawca** (ogłoszenie jest wystawione na platformie); hurtownie przy zapytaniu materiałowym; administrator. Osoba niezalogowana — nigdy |
| Dokładny adres prac | autor; oferent po zaakceptowaniu jego oferty; administrator |
| Dane kontaktowe klienta | oferent po zaakceptowaniu jego oferty; administrator |
| Treść oferty i rozpiska | jej autor; klient, do którego trafiła; administrator |
| Nazwa i kontakt oferenta | po akceptacji oferty; przy ofercie po zaproszeniu klient zna firmę z katalogu |
| Oferty konkurencji | wyłącznie klient, do którego trafiły |
| Szablony wycen | **wyłącznie ich właściciel**; nie widzi ich klient ani inny wykonawca, nawet po podaniu identyfikatora w adresie |
| Galeria realizacji | jawna — to materiał marketingowy wykonawcy |
| Opinie | jawne; ukrywane przez moderację |

## 3. Zdjęcia i pliki

Katalog `uploads/` **nie jest** serwowany statycznie. Każdy plik idzie przez `/zdjecie/:id`, które
sprawdza, czy konto ma dostęp do powiązanego ogłoszenia lub oferty. Zdjęcia wystawionego zlecenia
widzi każdy zalogowany wykonawca; zdjęcia szkicu, cudzej oferty i zlecenia innego klienta — nie. Nazwy plików są losowe, więc
nie da się ich odgadnąć, ale nawet znając identyfikator nie obejdzie się kontroli uprawnień.
Przyjmowane są tylko obrazy i PDF, maksymalnie 8 MB i 10 plików naraz.

Przy przeniesieniu zdjęć do magazynu obiektowego zasada zostaje ta sama: pliki prywatne, a aplikacja
wydaje krótko żyjące adresy dopiero po sprawdzeniu uprawnień.

## 4. Konta i hasła

- Hasła hashowane algorytmem `scrypt` z losową solą; minimalna długość 8 znaków.
- Porównanie hasła odporne na pomiar czasu.
- Sesja w ciasteczku `HttpOnly`, `SameSite=Lax`, ważna 14 dni, zapisana w bazie — można ją unieważnić.
- Konto zablokowane przez administratora traci dostęp natychmiast przy następnym żądaniu.
- Przed produkcją dołożyć: `Secure` na ciasteczku (wymaga HTTPS), ograniczenie liczby prób logowania,
  potwierdzenie adresu e-mail i reset hasła pocztą.

## 5. Usunięcie konta

Usunięcie anonimizuje dane logowania i kontaktowe oraz wygasza wszystkie sesje. Historia zaakceptowanych
wycen zostaje, ponieważ dokumentuje transakcję zawartą między dwiema stronami i druga strona ma prawo
się na nią powołać. W widokach takie konto pokazuje się jako „Konto usunięte”.

Do uzupełnienia przed produkcją: samodzielne usunięcie konta z poziomu ustawień użytkownika
(dziś robi to administrator) oraz eksport własnych danych na żądanie.

## 6. Kopie zapasowe

Plan do wdrożenia w etapie 3:

- codzienna kopia bazy, retencja 30 dni, trzymana poza serwerem aplikacji,
- kopia zdjęć razem z wersjonowaniem po stronie magazynu obiektowego,
- odtworzenie przećwiczone na środowisku testowym i opisane w instrukcji,
- czas odtworzenia do 4 godzin, dopuszczalna utrata danych do 24 godzin.

## 7. Dokumenty prawne

Serwis ma miejsce na regulamin (`/regulamin`) i politykę prywatności (`/prywatnosc`). Obecnie są to
szkielety z zakresem, który trzeba objąć — treść prawną przygotowuje prawnik zamawiającego.
Polityka prywatności wymaga uzupełnienia o dane administratora danych, podstawy prawne przetwarzania,
okresy retencji i listę podmiotów przetwarzających (hosting, magazyn zdjęć, poczta, monitorowanie).

## 8. Co dołożyć przed uruchomieniem produkcyjnym

1. HTTPS wymuszony, ciasteczko `Secure`, nagłówki bezpieczeństwa (HSTS, CSP, X-Content-Type-Options).
2. Ochrona przed CSRF na formularzach zmieniających dane (dziś chroni `SameSite=Lax`; token jest pewniejszy).
3. Ograniczenie liczby prób logowania i rejestracji z jednego adresu.
4. Potwierdzenie adresu e-mail i reset hasła.
5. Limity publikacji ogłoszeń i składania ofert — przeciw spamowi przy bezpłatnym starcie.
6. Rejestr zdarzeń administracyjnych (kto zablokował konto, kto ukrył opinię).
