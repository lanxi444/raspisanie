@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ============================================================
echo  Push "Raspisanie 1788" to a PRIVATE GitHub repository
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

echo.
set /p GH_USER=GitHub username: 
if not defined GH_USER (
  echo [ERROR] Username is empty.
  pause
  exit /b 1
)
set /p GH_REPO=Repository name [raspisanie7l]: 
if not defined GH_REPO set GH_REPO=raspisanie7l

echo.
where gh >nul 2>nul
if not errorlevel 1 (
  echo [3/6] GitHub CLI found.
  gh auth status >nul 2>nul
  if errorlevel 1 (
    echo [ERROR] Run first: gh auth login
    pause
    exit /b 1
  )
  echo [4/6] Creating private repository and pushing...
  gh repo create "%GH_USER%/%GH_REPO%" --private --source=. --remote=origin --push
  if errorlevel 1 (
    echo       Repository already exists? Trying to use it.
    gh repo view "%GH_USER%/%GH_REPO%" >nul 2>nul
    if errorlevel 1 (
      echo [ERROR] Cannot create repository or push.
      pause
      exit /b 1
    )
    gh repo edit "%GH_USER%/%GH_REPO%" --visibility private >nul 2>nul
    git remote remove origin >nul 2>nul
    git remote add origin https://github.com/%GH_USER%/%GH_REPO%.git
    git push -u origin main
    if errorlevel 1 (
      echo [ERROR] Push to existing repository failed.
      pause
      exit /b 1
    )
  )
  echo.
  echo Done: https://github.com/%GH_USER%/%GH_REPO%
  pause
  exit /b 0
)

echo GitHub CLI not found. Using GitHub API with a Personal Access Token.
echo Token needs scope "repo" or fine-grained Administration read/write.
echo The token is not written to project files.
echo.
set /p GH_TOKEN=GitHub token: 
if not defined GH_TOKEN (
  echo [ERROR] Token is empty.
  pause
  exit /b 1
)

echo [3/6] Creating private repository...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$u='%GH_USER%'; $r='%GH_REPO%'; $t='%GH_TOKEN%'; $h=@{Authorization=('Bearer '+$t); Accept='application/vnd.github+json'}; $b=@{name=$r; private=$true} | ConvertTo-Json; try { Invoke-RestMethod -Method Post -Uri 'https://api.github.com/user/repos' -Headers $h -Body $b | Out-Null; Write-Host '      Repository created.' } catch { $code=$_.Exception.Response.StatusCode.value__; if ($code -eq 422) { Write-Host '      Repository already exists.'; try { Invoke-RestMethod -Method Patch -Uri ('https://api.github.com/repos/'+$u+'/'+$r) -Headers $h -Body $b | Out-Null; Write-Host '      Repository set to private.' } catch { Write-Host '      Cannot set private. Check token permissions.'; exit 1 } } else { Write-Host ('      GitHub API error: '+$code); exit 1 } }"

if errorlevel 1 (
  echo [ERROR] Cannot create or configure repository.
  pause
  exit /b 1
)

echo [4/6] Configuring remote...
git remote remove origin >nul 2>nul
git remote add origin "https://%GH_USER%:%GH_TOKEN%@github.com/%GH_USER%/%GH_REPO%.git"

echo [5/6] Pushing to main...
git push -u origin main
set PUSH_RESULT=%ERRORLEVEL%

echo [6/6] Removing token from remote settings...
git remote set-url origin https://github.com/%GH_USER%/%GH_REPO%.git

if not "%PUSH_RESULT%"=="0" (
  echo.
  echo [ERROR] Push failed. Check token and repository name.
  echo Remote URL without token: https://github.com/%GH_USER%/%GH_REPO%.git
  pause
  exit /b 1
)

echo.
echo ============================================================
echo  Done. Private repository:
echo  https://github.com/%GH_USER%/%GH_REPO%
echo ============================================================
pause

