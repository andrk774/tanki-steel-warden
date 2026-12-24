@echo off
cd /d "%~dp0"
echo http://127.0.0.1:8090/
node serve-webgl.cjs
pause
