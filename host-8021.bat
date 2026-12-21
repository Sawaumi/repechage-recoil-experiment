@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1
if not errorlevel 1 (
  node tools\dev-server.mjs 8021
  if errorlevel 1 pause
  popd
  exit /b
)
set "pythonCmd=python"
where py.exe >nul 2>&1 && set "pythonCmd=py -3"
echo Serving http://localhost:8021/ (no Node.js found, in-browser sync API disabled) - press Ctrl+C to stop.
%pythonCmd% -m http.server 8021 --bind 127.0.0.1
if errorlevel 1 pause
popd
