# Jak uruchomić „Budujemy” na swoim komputerze

Platforma to zwykła aplikacja Node.js z bazą w jednym pliku. Nie potrzebuje
serwera, konta w chmurze ani niczego płatnego. Wszystko dzieje się u Ciebie.

## Najszybsza droga: dwuklik

W folderze są gotowe skrypty, które robią wszystko same — sprawdzają Node.js,
dociągają biblioteki, przygotowują bazę, startują serwer i otwierają
przeglądarkę:

- **Windows** — kliknij dwa razy **`start-windows.bat`**
- **Mac** — kliknij dwa razy **`start-mac.command`**
  (gdyby nie chciał się otworzyć: kliknij prawym → Otwórz → Otwórz. Za
  pierwszym razem Mac pyta, bo plik pochodzi z internetu.)

Jeśli to zadziała, resztę tej instrukcji możesz pominąć — wróć do niej tylko,
gdy coś pójdzie nie tak. Poniżej to samo ręcznie, krok po kroku.

---

## 1. Zainstaluj Node.js (raz, pięć minut)

Wejdź na **https://nodejs.org** i pobierz wersję **LTS**. Zainstaluj klikając
„Dalej”. Nic nie trzeba ustawiać.

Sprawdź, czy się udało. Otwórz:
- **Windows** — menu Start, wpisz `cmd`, Enter
- **Mac** — Launchpad, wpisz `Terminal`, Enter

i wpisz:

```
node -v
```

Jeśli pokaże się coś w stylu `v22.11.0`, jest dobrze.

## 2. Wejdź do folderu z projektem

W tym samym oknie:

```
cd sciezka/do/folderu/strona
```

Najprościej: wpisz `cd ` (ze spacją na końcu) i **przeciągnij folder** z
Eksploratora/Findera na okno terminala — ścieżka wklei się sama. Potem Enter.

Sprawdź, czy jesteś we właściwym miejscu:

```
dir package.json        (Windows)
ls package.json         (Mac)
```

Musi pokazać plik `package.json`.

## 3. Doinstaluj to, czego projekt potrzebuje (raz)

```
npm install
```

Potrwa minutę i wypisze dużo tekstu. Ostrzeżenia (`warn`) można zignorować —
liczy się brak słowa `error`.

## 4. Przygotuj bazę z danymi przykładowymi (raz)

```
npm run reset
```

To tworzy bazę, kategorie, podpowiedzi i cztery konta do testów:

| rola       | e-mail                        | hasło      |
|------------|-------------------------------|------------|
| klient     | `klient@platforma.test`       | `demo1234` |
| wykonawca  | `wykonawca@platforma.test`    | `demo1234` |
| hurtownia  | `hurtownia@platforma.test`    | `demo1234` |
| admin      | `admin@platforma.test`        | `demo1234` |

## 5. Uruchom

```
npm start
```

Zobaczysz:

```
Platforma budowlana → http://localhost:3000
```

Otwórz w przeglądarce **http://localhost:3000** — strona działa.

**Nie zamykaj tego okna.** Dopóki jest otwarte, strona chodzi. Żeby zatrzymać:
`Ctrl + C`.

## Codzienne używanie

Już tylko dwa kroki: wejdź do folderu (`cd ...`) i `npm start`. Punktów 1–4 nie
powtarzasz. `npm run reset` kasuje wszystkie dane i zasiewa je od nowa — używaj
tylko wtedy, gdy chcesz czystego startu.

## Dostęp z telefonu

### W domu, po Wi-Fi — od razu

Nic nie trzeba sprawdzać: przy starcie serwer **sam wypisuje adres**, pod
którym otworzysz stronę na telefonie. Wygląda to tak:

```
Platforma budowlana → http://localhost:3000

Z telefonu w tej samej sieci Wi-Fi wpisz:
   http://192.168.1.14:3000
```

Wpisz ten adres w przeglądarce telefonu. Warunek: telefon i komputer na tym
samym Wi-Fi.

Jeśli nie wchodzi, zapora systemowa blokuje port — przy pierwszym uruchomieniu
Windows zapyta, czy wpuścić Node.js: zgódź się na **sieć prywatną**.

### Spoza domu

To osobny temat i zrobimy go razem w następnym kroku. W skrócie są dwie drogi:

- **prywatna sieć (Tailscale)** — telefon widzi komputer jak w domu,
  z dowolnego miejsca, a dla reszty świata strona nie istnieje. Nic nie
  wystawiamy publicznie. To polecam.
- **tunel (cloudflared)** — dostajesz adres w internecie. Szybsze, ale strona
  staje się publiczna, więc wcześniej trzeba dołożyć hasło wstępu.

W obu przypadkach uruchamiasz aplikację tak:

```
ZA_PROXY=1 npm start           (Mac)
set ZA_PROXY=1 && npm start    (Windows)
```

`ZA_PROXY=1` mówi aplikacji, że stoi za tunelem — dzięki temu wie, że
połączenie jest szyfrowane, i poprawnie rozpoznaje adres IP przy
zabezpieczeniu logowania.

## Gdy coś nie działa

| komunikat | co zrobić |
|---|---|
| `node: command not found` / `nie jest rozpoznawane` | Node.js nie jest zainstalowany albo trzeba zamknąć i otworzyć terminal na nowo |
| `EADDRINUSE` (port zajęty) | Strona już chodzi w innym oknie. Zamknij je albo `PORT=3001 npm start` |
| `Cannot find module` | Zapomniany `npm install` |
| `Brak kont demonstracyjnych` | Zapomniany `npm run reset` |
| strona pusta / błąd bazy | `npm run reset`, a potem **zamknij i uruchom serwer na nowo** |

## Co jest w środku

```
src/routes/     adresy stron (co się dzieje po kliknięciu)
src/views/      wygląd stron (szablony EJS)
src/lib/        logika: baza, uprawnienia, kategorie, podpowiedzi
public/         style i skrypty przeglądarki
tests/e2e.js    223 testy — uruchom przez „npm test” przy włączonym serwerze
data/app.db     cała baza w jednym pliku (kopia zapasowa = skopiuj ten plik)
uploads/        zdjęcia wgrane przez użytkowników
```

Testy: uruchom serwer w jednym oknie (`npm start`), a w drugim `npm test`.
