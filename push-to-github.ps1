param(
  [string]$Repo = $env:GH_REPO
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($Repo)) {
  $Repo = "raspisanie-1788"
}
$Repo = ($Repo -replace "[^A-Za-z0-9._-]", "-").Trim("-")
if ([string]::IsNullOrWhiteSpace($Repo)) {
  $Repo = "raspisanie-1788"
}

function Find-Gh {
  $cmd = Get-Command gh -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }

  $paths = @(
    (Join-Path $env:ProgramFiles "GitHub CLI\gh.exe"),
    (Join-Path ${env:ProgramFiles(x86)} "GitHub CLI\gh.exe"),
    (Join-Path $env:LOCALAPPDATA "Programs\GitHub CLI\gh.exe"),
    (Join-Path $env:LOCALAPPDATA "Raspisanie1788\gh\bin\gh.exe")
  )
  foreach ($p in $paths) {
    if ($p -and (Test-Path $p)) { return $p }
  }

  $portableRoot = Join-Path $env:LOCALAPPDATA "Raspisanie1788\gh"
  if (Test-Path $portableRoot) {
    $found = Get-ChildItem -Path $portableRoot -Filter gh.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { return $found.FullName }
  }
  return $null
}

function Install-GhPortable {
  Write-Host "[3/6] GitHub CLI not found. Downloading portable gh.exe..."
  $api = Invoke-RestMethod -Uri "https://api.github.com/repos/cli/cli/releases/latest" -Headers @{ "User-Agent" = "raspisanie-1788-push" }
  $asset = $api.assets | Where-Object { $_.name -like "gh_*_windows_amd64.zip" } | Select-Object -First 1
  if (-not $asset) {
    throw "Cannot find GitHub CLI Windows archive in the latest release."
  }
  $root = Join-Path $env:LOCALAPPDATA "Raspisanie1788\gh"
  $zip = Join-Path $env:TEMP $asset.name
  if (Test-Path $root) { Remove-Item -Path $root -Recurse -Force }
  New-Item -ItemType Directory -Path $root -Force | Out-Null
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zip -UseBasicParsing
  Expand-Archive -Path $zip -DestinationPath $root -Force
  Remove-Item -Path $zip -Force -ErrorAction SilentlyContinue
  $gh = Get-ChildItem -Path $root -Filter gh.exe -Recurse | Select-Object -First 1
  if (-not $gh) {
    throw "gh.exe not found after unpacking."
  }
  return $gh.FullName
}

$gh = Find-Gh
if (-not $gh) {
  $winget = Get-Command winget -ErrorAction SilentlyContinue
  if ($winget) {
    Write-Host "[3/6] Installing GitHub CLI via winget..."
    & winget install --id GitHub.cli --exact --source winget --silent --accept-package-agreements --accept-source-agreements --disable-interactivity
    $gh = Find-Gh
  }
}
if (-not $gh) {
  $gh = Install-GhPortable
}
if (-not $gh) {
  Write-Host "[ERROR] Cannot find or install GitHub CLI." -ForegroundColor Red
  exit 1
}
Write-Host "      GitHub CLI: $gh"

Write-Host "[4/6] Checking GitHub authorization..."
$authOk = $false
$oldEap = $ErrorActionPreference
$ErrorActionPreference = "SilentlyContinue"
try {
  $null = & $gh auth status 2>&1
  $authOk = ($LASTEXITCODE -eq 0)
} catch {
  $authOk = $false
}
$ErrorActionPreference = $oldEap

if (-not $authOk) {
  Write-Host "      Opening browser for GitHub login..."
  & $gh auth login --hostname github.com --git-protocol https --web
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] GitHub authorization failed." -ForegroundColor Red
    exit 1
  }
}
$ErrorActionPreference = "SilentlyContinue"
& $gh auth setup-git *> $null
$ErrorActionPreference = $oldEap

$branch = (& git branch --show-current).Trim()
if ([string]::IsNullOrWhiteSpace($branch)) {
  & git checkout -b main
  $branch = "main"
}

Write-Host "[5/6] Creating PRIVATE repository and pushing..."
$remotes = @(& git remote)
if ($remotes -contains "origin") { & git remote remove origin | Out-Null }
& $gh repo create $Repo --private --source=. --remote=origin --push
if ($LASTEXITCODE -ne 0) {
  Write-Host "      Repository already exists. Making sure it is private..."
  & $gh repo view $Repo *> $null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Cannot create repository or push." -ForegroundColor Red
    exit 1
  }
  & $gh repo edit $Repo --visibility private *> $null
  $user = (& $gh api user --jq ".login").Trim()
  $remotes = @(& git remote)
  if ($remotes -contains "origin") { & git remote remove origin | Out-Null }
  & git remote add origin "https://github.com/$user/$Repo.git"
  & git push -u origin $branch
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] Push to existing repository failed." -ForegroundColor Red
    exit 1
  }
}

$url = (& $gh repo view $Repo --json url --jq ".url").Trim()
Write-Host "[6/6] Done."
Write-Host ""
Write-Host "Private repository: $url" -ForegroundColor Green
exit 0
