@echo off
setlocal
pushd "%~dp0frontend" || exit /b 1
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 and reopen this file.
  goto fail
)
echo Preparing the GitHub Pages edition locally. No upload or Git operation.
call npm.cmd ci
if errorlevel 1 goto fail
call npm.cmd run build:pages
if errorlevel 1 goto fail
echo Opening http://127.0.0.1:8858/ . Press Ctrl+C to stop the viewer.
call npm.cmd run preview -- --host 127.0.0.1 --port 8858 --strictPort --open
if errorlevel 1 goto fail
popd
exit /b 0
:fail
echo Preview stopped. Check the message above.
popd
pause
exit /b 1
