@echo off
chcp 65001 >nul
title Budujemy - platforma budowlana
cd /d "%~dp0"

echo.
echo   ==========================================
echo     BUDUJEMY - uruchamianie platformy
echo   ==========================================
echo.

rem --- Node.js: jak go nie ma, probujemy zainstalowac sami przez winget ---
where node >nul 2>nul
if errorlevel 1 (
  echo   Nie znaleziono Node.js. Probuje zainstalowac automatycznie...
  echo   Windows moze zapytac o zgode - zgodz sie.
  echo.
  where winget >nul 2>nul
  if errorlevel 1 goto BRAK_NODE
  winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  rem winget nie odswieza PATH w tym oknie - dopisujemy typowa sciezke recznie
  set "PATH=%PATH%;%ProgramFiles%\\nodejs;%LOCALAPPDATA%\\Programs\\nodejs"
  where node >nul 2>nul
  if errorlevel 1 goto ZAMKNIJ_I_OTWORZ
  echo   Node.js zainstalowany.
)

for /f "tokens=*" %%v in ('node -v') do echo   Node.js %%v - jest.

if not exist "node_modules" (
  echo   Pierwsze uruchomienie: dociagam biblioteki. Potrwa okolo minuty...
  call npm install
  if errorlevel 1 goto BLAD_NPM
  echo   Biblioteki gotowe.
)

if not exist "data\\app.db" (
  echo   Przygotowuje baze z danymi przykladowymi...
  call npm run reset
  echo   Baza gotowa.
)

echo.
echo   Konta do logowania - haslo wszedzie: demo1234
echo      klient@platforma.test
echo      wykonawca@platforma.test
echo      hurtownia@platforma.test
echo      admin@platforma.test
echo.
echo   TEGO OKNA NIE ZAMYKAJ - dopoki jest otwarte, strona dziala.
echo   Zatrzymanie: Ctrl + C
echo.

start "" http://localhost:3000
call npm start
goto KONIEC

:BRAK_NODE
echo.
echo   [!] Nie mam czym zainstalowac Node.js automatycznie.
echo       Pobierz wersje LTS z https://nodejs.org , zainstaluj,
echo       zamknij to okno i kliknij ten plik jeszcze raz.
echo.
start "" https://nodejs.org
pause
exit /b 1

:ZAMKNIJ_I_OTWORZ
echo.
echo   Node.js zostal zainstalowany, ale to okno jeszcze o tym nie wie.
echo   ZAMKNIJ to okno i kliknij ten plik jeszcze raz - wtedy ruszy.
echo.
pause
exit /b 0

:BLAD_NPM
echo.
echo   [!] Nie udalo sie dociagnac bibliotek. Sprawdz polaczenie z internetem
echo       i kliknij ten plik jeszcze raz.
echo.
pause
exit /b 1

:KONIEC
echo.
echo   Serwer zatrzymany.
pause
