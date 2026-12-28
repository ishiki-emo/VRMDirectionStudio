@echo off
setlocal
node "%~dp0studio.mjs" %*
if errorlevel 1 (
  if "%~1"=="" pause
  exit /b 1
)
