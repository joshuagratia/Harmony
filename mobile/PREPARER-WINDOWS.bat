@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js n est pas installe. Installez la version LTS depuis https://nodejs.org puis relancez ce fichier. & pause & exit /b 1)
echo Preparation d Harmony : telechargement des composants (5 a 10 minutes)...
call npm install --legacy-peer-deps
if errorlevel 1 (echo Echec : verifiez la connexion Internet puis relancez ce fichier. & pause & exit /b 1)
echo.
echo Termine. Ouvrez maintenant le dossier "android" dans Android Studio.
pause
