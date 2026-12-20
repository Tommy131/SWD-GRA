@echo off
rem Doppelklick: GRA-Praesentation ueber Cloudflare Tunnel oeffentlich machen (siehe tunnel.ps1)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tunnel.ps1" %*
pause
