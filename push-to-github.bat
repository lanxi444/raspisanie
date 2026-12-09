@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================================
echo  Create PRIVATE GitHub repo and push "Raspisanie 1788"
echo  Authorization: browser (Windows Credential Manager)
echo ============================================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Git not found. Install Git for Windows and run again.
  pause
  exit /b 1
)

if not exist ".git" (
  echo [1/6] Initializing git repository...
  git init -b main
) else (
  echo [1/6] Git repository already exists.
)

git config user.name >nul 2>nul
if errorlevel 1 git config user.name "raspisanie7l"
git config user.email >nul 2>nul
if errorlevel 1 git config user.email "raspisanie7l@users.noreply.github.com"

echo [2/6] Adding files...
git add -A
git commit -m "Update schedule: 55 classes, teachers and rooms" >nul 2>nul
if errorlevel 1 echo       No new changes to commit.

set "GH_REPO=%~1"
if not defined GH_REPO set "GH_REPO=raspisanie-1788"

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0push-to-github.ps1" -Repo "%GH_REPO%"
if errorlevel 1 (
  echo.
  echo [ERROR] Push failed.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo  Done. Private repository is on GitHub.
echo ============================================================
pause
