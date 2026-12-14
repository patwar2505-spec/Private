#!/bin/bash
# Budujemy — uruchamianie platformy na Macu.
# Jeśli plik nie chce się uruchomić po dwukliku, otwórz Terminal i wykonaj raz:
#   chmod +x "ścieżka/do/start-mac.command"

cd "$(dirname "$0")" || exit 1

echo
echo "  ============================================"
echo "    BUDUJEMY — uruchamianie platformy"
echo "  ============================================"
echo

if ! command -v node >/dev/null 2>&1; then
  echo "  [!] Nie znaleziono Node.js."
  echo
  echo "  Pobierz wersję LTS z https://nodejs.org, zainstaluj,"
  echo "  zamknij to okno i uruchom plik jeszcze raz."
  echo
  read -r -p "  Enter zamyka okno. " _
  exit 1
fi
echo "  Node.js $(node -v) — jest."

if [ ! -d node_modules ]; then
  echo "  Pierwsze uruchomienie: dociągam biblioteki. Potrwa około minuty..."
  if ! npm install; then
    echo
    echo "  [!] Instalacja bibliotek się nie powiodła. Sprawdź połączenie z internetem."
    read -r -p "  Enter zamyka okno. " _
    exit 1
  fi
  echo "  Biblioteki gotowe."
fi

if [ ! -f data/app.db ]; then
  echo "  Przygotowuję bazę z danymi przykładowymi..."
  npm run reset
  echo "  Baza gotowa. Konta testowe: klient@platforma.test / demo1234"
fi

echo
echo "  Startuję serwer. Przeglądarka otworzy się za chwilę."
echo "  TEGO OKNA NIE ZAMYKAJ — dopóki jest otwarte, strona działa."
echo "  Zatrzymanie: Ctrl + C"
echo

( sleep 2; open http://localhost:3000 ) &
npm start

echo
echo "  Serwer zatrzymany."
read -r -p "  Enter zamyka okno. " _
