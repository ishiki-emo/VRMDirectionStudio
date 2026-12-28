@echo off
setlocal
chcp 65001 >nul
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js が見つかりません。https://nodejs.org/ja から入れて、もう一度開いてください。
  if "%~1"=="" pause
  exit /b 1
)
if not exist "%~dp0node_modules\ws" (
  echo 初回の準備をしています。数分かかることがあります…
  pushd "%~dp0"
  call npm ci
  if errorlevel 1 goto failed
  popd
)
if not exist "%~dp0MorningStudio.html" (
  pushd "%~dp0"
  call npm run build
  if errorlevel 1 goto failed
  popd
)
node "%~dp0studio.mjs" %*
if errorlevel 1 (
  if "%~1"=="" pause
  exit /b 1
)
exit /b 0
:failed
popd
echo 準備に失敗しました。上の文字をそのままAIに見せて相談してください。
if "%~1"=="" pause
exit /b 1
