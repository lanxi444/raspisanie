@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================================
echo  Create PRIVATE GitHub repo and push "Raspisanie 1788"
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

where gh >nul 2>nul
if not errorlevel 1 (
  gh auth status >nul 2>nul
  if not errorlevel 1 (
    echo [3/6] GitHub CLI found and authorized.
    echo [4/6] Creating private repository and pushing...
    gh repo create "%GH_REPO%" --private --source=. --remote=origin --push
    if errorlevel 1 (
      echo       Repository already exists? Trying to use it.
      gh repo view "%GH_REPO%" >nul 2>nul
      if errorlevel 1 (
        echo [ERROR] Cannot create repository or push.
        pause
        exit /b 1
      )
      gh repo edit "%GH_REPO%" --visibility private >nul 2>nul
      git remote remove origin >nul 2>nul
      gh repo set-default "%GH_REPO%" >nul 2>nul
      git push -u origin main
      if errorlevel 1 (
        echo [ERROR] Push to existing repository failed.
        pause
        exit /b 1
      )
    )
    echo.
    gh repo view "%GH_REPO%" --json url -q ".url"
    pause
    exit /b 0
  )
)

if not defined GH_TOKEN (
  if exist "github-token.txt" (
    for /f "usebackq delims=" %%A in (`powershell -NoProfile -Command "(Get-Content -Raw 'github-token.txt').Trim()"`) do set "GH_TOKEN=%%A"
  )
)

if not defined GH_TOKEN (
  echo GitHub CLI is not authorized. Enter a Personal Access Token once.
  echo Token needs scope "repo" ^(classic^) or fine-grained Administration: read/write.
  echo You can also put the token into github-token.txt ^(it is gitignored^).
  echo.
  set /p GH_TOKEN=GitHub token: 
)

if "!GH_TOKEN!"=="" (
  echo [ERROR] Token is empty.
  pause
  exit /b 1
)

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0push-to-github.ps1" -Repo "%GH_REPO%" -Token "%GH_TOKEN%"
if errorlevel 1 (
  echo.
  echo [ERROR] Push failed. Check the token and try again.
  pause
  exit /b 1
)

echo.
echo ============================================================
echo  Done. Private repository is on GitHub.
echo ============================================================
pause
