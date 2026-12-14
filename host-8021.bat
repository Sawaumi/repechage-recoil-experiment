@echo off
setlocal
pushd "%~dp0" || exit /b 1
set "pythonCmd=python"
where py.exe >nul 2>&1 && set "pythonCmd=py -3"
echo Serving http://localhost:8021/ - press Ctrl+C to stop.
%pythonCmd% -m http.server 8021 --bind 127.0.0.1
if errorlevel 1 pause
popd
