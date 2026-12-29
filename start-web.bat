@echo off
title Web-QLTG Server
set PATH=C:\Program Files\nodejs;C:\Program Files\PostgreSQL\16\bin;%PATH%
cd /d "%~dp0"
echo Dang khoi dong Web-QLTG tai http://localhost:3000 ...
npm.cmd run start
pause
