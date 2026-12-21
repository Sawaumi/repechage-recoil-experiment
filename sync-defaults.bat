@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0" || exit /b 1

where node.exe >nul 2>&1
if errorlevel 1 (
  echo [ERROR] 未找到 Node.js，请先安装 Node.js 并加入 PATH。
  pause
  exit /b 1
)

if "%~1"=="" (
  echo [1/2] 同步 Downloads 中最新的 repechage-presets-*.json（找不到则读剪贴板）...
  node tools\sync-defaults.mjs
  if errorlevel 1 goto :fail
  echo.
  echo [2/2] 校验源码默认值一致性...
  node tools\sync-defaults.mjs --check
  if errorlevel 1 goto :fail
) else (
  echo [1/2] 同步指定文件：%~1
  node tools\sync-defaults.mjs --file "%~1"
  if errorlevel 1 goto :fail
  echo.
  echo [2/2] 校验源码默认值一致性...
  node tools\sync-defaults.mjs --file "%~1" --check
  if errorlevel 1 goto :fail
)

echo.
echo --- git diff --stat ---
git diff --stat config.js guidelines/defaults.md
echo.
echo [OK] 已同步完成！如确认无误可自行提交。
pause
popd
exit /b 0

:fail
echo.
echo [FAIL] 同步或校验失败，请查看上方报错。
pause
popd
exit /b 1
