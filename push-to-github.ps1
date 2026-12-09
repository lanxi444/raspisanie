param(
  [string]$Repo = $env:GH_REPO,
  [string]$Token = $env:GH_TOKEN
)

$ErrorActionPreference = "Stop"

if ([string]::IsNullOrWhiteSpace($Token)) {
  Write-Host "[ERROR] GitHub token is empty." -ForegroundColor Red
  exit 1
}
if ([string]::IsNullOrWhiteSpace($Repo)) {
  $Repo = "raspisanie-1788"
}
$Repo = ($Repo -replace "[^A-Za-z0-9._-]", "-").Trim("-")
if ([string]::IsNullOrWhiteSpace($Repo)) {
  $Repo = "raspisanie-1788"
}

$headers = @{
  Authorization = "Bearer $Token"
  Accept = "application/vnd.github+json"
  "User-Agent" = "raspisanie-1788-push"
}

Write-Host "[3/6] Checking token and GitHub account..."
try {
  $me = Invoke-RestMethod -Method Get -Uri "https://api.github.com/user" -Headers $headers
} catch {
  Write-Host "[ERROR] Token is invalid or GitHub API is unavailable." -ForegroundColor Red
  exit 1
}

$User = $me.login
if ([string]::IsNullOrWhiteSpace($User)) {
  Write-Host "[ERROR] Cannot get GitHub username from token." -ForegroundColor Red
  exit 1
}
Write-Host "      Account: $User"
Write-Host "      Repository: $Repo"

Write-Host "[4/6] Creating PRIVATE repository..."
$body = @{
  name = $Repo
  private = $true
  description = "Offline schedule of School 1788"
  has_issues = $true
  has_wiki = $false
} | ConvertTo-Json

$created = $false
try {
  Invoke-RestMethod -Method Post -Uri "https://api.github.com/user/repos" -Headers $headers -Body $body | Out-Null
  $created = $true
  Write-Host "      Repository created."
} catch {
  $status = $null
  try { $status = [int]$_.Exception.Response.StatusCode } catch {}
  if ($status -eq 422) {
    Write-Host "      Repository already exists. Making sure it is private..."
    try {
      Invoke-RestMethod -Method Patch -Uri "https://api.github.com/repos/$User/$Repo" -Headers $headers -Body $body | Out-Null
      Write-Host "      Repository is private."
    } catch {
      Write-Host "[ERROR] Repository exists but cannot be set to private. Check token permissions." -ForegroundColor Red
      exit 1
    }
  } else {
    Write-Host "[ERROR] GitHub API error: $status" -ForegroundColor Red
    exit 1
  }
}

Write-Host "[5/6] Pushing to main..."
$remote = "https://github.com/$User/$Repo.git"
$authRemote = "https://{0}:{1}@github.com/{0}/{2}.git" -f $User, $Token, $Repo

git remote remove origin 2>$null | Out-Null
git remote add origin $authRemote
git push -u origin main
$pushCode = $LASTEXITCODE
git remote set-url origin $remote

if ($pushCode -ne 0) {
  Write-Host "[ERROR] Push failed. Check token permissions." -ForegroundColor Red
  exit 1
}

Write-Host "[6/6] Done."
Write-Host ""
Write-Host "Private repository: https://github.com/$User/$Repo" -ForegroundColor Green
exit 0
