@echo off
setlocal EnableExtensions
title Giftnify website - http://localhost:8000
cd /d "%~dp0"

echo.
echo  ==========================================
echo    Giftnify website (local test copy)
echo    Version: 8 Dec 2026 - leaderboard, birthday reminders, Google Contacts and Calendar
echo  ==========================================
echo.

rem ---------- Find PHP 8.2 or newer ----------
rem Several PHPs can be installed (XAMPP's may be older). Try each one and use
rem the first that is 8.2+. Every call uses CALL because Herd's "php" is a .bat.
set "PHP="
for /f "delims=" %%C in ('where /r "%USERPROFILE%\.config\herd" php.exe 2^>nul') do call :try "%%C"
for /f "delims=" %%C in ('where /r "%ProgramFiles%\Herd" php.exe 2^>nul') do call :try "%%C"
for /f "delims=" %%C in ('where php 2^>nul') do call :try "%%C"
for /d %%D in ("C:\laragon\bin\php\php-8*") do call :try "%%D\php.exe"
call :try "C:\xampp\php\php.exe"
if defined PHP goto havephp

echo [!] This website needs PHP 8.2 or newer, and none was found.
echo     The PHP that XAMPP installed is older.
echo     Easiest fix: open Laravel Herd, go to PHP, install PHP 8.3 or 8.4,
echo     then close this window and run START-WEBSITE.bat again.
echo     (No Herd? Get it free from https://herd.laravel.com/windows)
pause
exit /b 1

:try
if defined PHP goto :eof
if not exist "%~1" goto :eof
call "%~1" -r "exit(PHP_VERSION_ID >= 80200 ? 0 : 1);" >nul 2>nul
if errorlevel 1 goto :eof
for /f "usebackq delims=" %%B in (`call "%~1" -r "echo PHP_BINARY;"`) do set "PHP=%%B"
goto :eof

:havephp
echo  Using PHP at %PHP%
for /f "tokens=1,2" %%A in ('call "%PHP%" -v ^| findstr /b "PHP"') do echo  Using %%A %%B

call "%PHP%" -r "exit(extension_loaded('pdo_sqlite') ? 0 : 1);"
if errorlevel 1 (
  echo [!] Your PHP is missing the SQLite extension.
  echo     XAMPP: open C:\xampp\php\php.ini, remove the ; before extension=pdo_sqlite and extension=sqlite3, save, and run this again.
  echo     Or install Laravel Herd, which includes it.
  pause
  exit /b 1
)

rem ---------- First-run housekeeping ----------
for %%F in (storage\framework\cache storage\framework\sessions storage\framework\views storage\logs bootstrap\cache) do if not exist "%%F" mkdir "%%F"
call "%PHP%" artisan optimize:clear >nul 2>nul
call "%PHP%" artisan migrate --force >nul
if not exist "public\storage" call "%PHP%" artisan storage:link >nul 2>nul

rem ---------- Port: never fall back silently to an old copy ----------
rem If another Giftnify (an older copy) is still running, the browser would show that one.
set "PORT="
for %%P in (8000 8001 8002 8003 8004 8005) do if not defined PORT (
  call "%PHP%" -r "$s=@fsockopen('127.0.0.1',%%P,$e,$m,0.3); exit($s?1:0);"
  if not errorlevel 1 set "PORT=%%P"
)
if not defined PORT set "PORT=8010"
if not "%PORT%"=="8000" (
  echo.
  echo  [!] Something else is already using http://localhost:8000
  echo      - probably an OLDER Giftnify window that is still open.
  echo      Close any other black Giftnify windows to stop it.
  echo      This copy will run on http://localhost:%PORT% instead.
)

echo.
echo  Opening http://localhost:%PORT% in your browser.
echo  Keep this window open while you test. Close it to stop the website.
echo.
start "" "http://localhost:%PORT%"
call "%PHP%" artisan serve --host=127.0.0.1 --port=%PORT%
echo.
echo  The website stopped. If you didn't close it yourself, the message above says why.
pause
