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

function Get-GitHubCredential {
  $inputText = "protocol=https`nhost=github.com`n`n"
  try {
    $lines = $inputText | git credential fill 2>$null
  } catch {
    return $null
  }
  if ($LASTEXITCODE -ne 0 -or -not $lines) { return $null }
  $user = (($lines | Where-Object { $_ -like "username=*" }) -replace "^username=", "").Trim()
  $token = (($lines | Where-Object { $_ -like "password=*" }) -replace "^password=", "").Trim()
  if ([string]::IsNullOrWhiteSpace($token)) { return $null }
  return @{ User = $user; Token = $token }
}

function Get-GitHubUser([string]$Token) {
  $headers = @{
    Authorization = "Bearer $Token"
    Accept = "application/vnd.github+json"
    "User-Agent" = "raspisanie-1788-push"
  }
  try {
    $me = Invoke-RestMethod -Method Get -Uri "https://api.github.com/user" -Headers $headers
    if ($me.login) { return $me.login }
  } catch {}
  return $null
}

Write-Host "[3/6] Linking GitHub account via Windows Credential Manager..."
$helper = (& git config --global credential.helper) 2>$null
if ([string]::IsNullOrWhiteSpace(($helper -join ""))) {
  & git config --global credential.helper manager
}

$cred = Get-GitHubCredential
$ghUser = if ($cred) { Get-GitHubUser $cred.Token } else { $null }

if (-not $ghUser) {
  Write-Host "      Browser login..."
  try {
    & git credential-manager github login --web
  } catch {
    Write-Host "[ERROR] Git Credential Manager not found. Install Git for Windows." -ForegroundColor Red
    exit 1
  }
  $cred = Get-GitHubCredential
  $ghUser = if ($cred) { Get-GitHubUser $cred.Token } else { $null }
}

if (-not $ghUser) {
  Write-Host "      Token expired. Re-linking account..."
  & git credential-manager github login --web --force
  $cred = Get-GitHubCredential
  $ghUser = if ($cred) { Get-GitHubUser $cred.Token } else { $null }
}

if (-not $ghUser) {
  Write-Host "[ERROR] Cannot log in to GitHub." -ForegroundColor Red
  exit 1
}

$token = $cred.Token
Write-Host "      Account: $ghUser"
Write-Host "      Repository: $Repo"

$headers = @{
  Authorization = "Bearer $token"
  Accept = "application/vnd.github+json"
  "User-Agent" = "raspisanie-1788-push"
}
$body = @{
  name = $Repo
  private = $true
  description = "Offline schedule of School 1788"
  has_issues = $true
  has_wiki = $false
} | ConvertTo-Json

Write-Host "[4/6] Creating PRIVATE repository..."
try {
  Invoke-RestMethod -Method Post -Uri "https://api.github.com/user/repos" -Headers $headers -Body $body | Out-Null
  Write-Host "      Repository created."
} catch {
  $status = $null
  try { $status = [int]$_.Exception.Response.StatusCode } catch {}
  if ($status -eq 422) {
    Write-Host "      Repository already exists. Making sure it is private..."
    try {
      Invoke-RestMethod -Method Patch -Uri "https://api.github.com/repos/$ghUser/$Repo" -Headers $headers -Body $body | Out-Null
      Write-Host "      Repository is private."
    } catch {
      Write-Host "[ERROR] Cannot set repository to private." -ForegroundColor Red
      exit 1
    }
  } else {
    Write-Host "[ERROR] GitHub API error: $status" -ForegroundColor Red
    exit 1
  }
}

$branch = (& git branch --show-current).Trim()
if ([string]::IsNullOrWhiteSpace($branch)) {
  & git checkout -b main
  $branch = "main"
}

$remote = "https://github.com/$ghUser/$Repo.git"
$web = "https://github.com/$ghUser/$Repo"
$remotes = @(& git remote)
if ($remotes -contains "origin") { & git remote remove origin | Out-Null }
& git remote add origin $remote

Write-Host "[5/6] Pushing to $branch..."
& git push -u origin $branch
$pushCode = $LASTEXITCODE

if ($pushCode -ne 0) {
  Write-Host "      Retrying with account token..."
  $authRemote = "https://{0}:{1}@github.com/{0}/{2}.git" -f $ghUser, $token, $Repo
  & git remote set-url origin $authRemote
  & git push -u origin $branch
  $pushCode = $LASTEXITCODE
  & git remote set-url origin $remote
}

if ($pushCode -ne 0) {
  Write-Host "[ERROR] Push failed." -ForegroundColor Red
  exit 1
}

Write-Host "[6/6] Done."
Write-Host ""
Write-Host "Private repository: $web" -ForegroundColor Green
exit 0
