@echo off
cd /d "C:\Users\MCO\Desktop\gyd"
echo Vesta Global - Build ve sunucu baslatiliyor...
echo.
echo [1/2] Proje derleniyor...
call npm run build
echo.
echo [2/2] Sunucu baslatiliyor...
node server.js
pause
