@echo off
rem Hosts LAN MOBA for everybody on your network. Double-click to start, Ctrl+C to stop.
rem "pushd" also works when the folder lives inside WSL (\\wsl.localhost\...).
pushd "%~dp0"
where node >nul 2>nul || (echo Node.js was not found. Install it from https://nodejs.org and try again, or use LanMOBA.exe, which does not need it: see README. & pause & exit /b 1)
node server\index.js %*
popd
pause
