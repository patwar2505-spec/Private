@echo off
chcp 65001 >nul
title Budujemy - platforma budowlana
cd /d "%~dp0"

echo.
echo   ============================================
echo     BUDUJEMY - uruchamianie platformy
echo   ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo   [!] Nie znaleziono Node.js.
  echo.
  echo   Pobierz wersje LTS z https://nodejs.org
  echo   zainstaluj, ZAMKNIJ to okno i uruchom plik jeszcze raz.
  echo.
  pause
  exit /b 1
)
for /f "tokens=*" %%v in ('node -v') do echo   Node.js %%v - jest.

if not exist "node_modules" (
  echo   Pierwsze uruchomienie: dociagam biblioteki. Potrwa okolo minuty...
  call npm install
  if errorlevel 1 (
    echo.
    echo   [!] Instalacja bibliotek sie nie powiodla. Sprawdz polaczenie z internetem.
    pause
    exit /b 1
  )
  echo   Biblioteki gotowe.
)

if not exist "data\app.db" (
  echo   Przygotowuje baze z danymi przykladowymi...
  call npm run reset
  echo   Baza gotowa. Konta testowe: klient@platforma.test / demo1234
)

echo.
echo   Startuje serwer. Przegladarka otworzy sie za chwile.
echo   TEGO OKNA NIE ZAMYKAJ - dopoki jest otwarte, strona dziala.
echo   Zatrzymanie: Ctrl + C
echo.

start "" http://localhost:3000
npm start

echo.
echo   Serwer zatrzymany.
pause
