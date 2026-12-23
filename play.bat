@echo off
rem Starts Drain Sim in its own window on the faster graphics card. Uruchamia gre na mocnej karcie graficznej.
setlocal
set "GRA=%~dp0DrainSim.html"
set "GRA=%GRA:\=/%"
set "B=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" (start "" "%~dp0DrainSim.html" & exit /b)
start "" "%B%" --app="file:///%GRA%" --user-data-dir="%~dp0profil" --force_high_performance_gpu --start-maximized --no-first-run --no-default-browser-check
