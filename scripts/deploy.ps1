param([switch]$ProvisionOwner)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
node scripts/check.cjs
if ($LASTEXITCODE -ne 0) { throw "Source validation failed." }
if (-not (Get-Command firebase.cmd -ErrorAction SilentlyContinue)) { throw "Install Firebase CLI: npm.cmd install -g firebase-tools" }
firebase.cmd login
if ($LASTEXITCODE -ne 0) { throw "Firebase login failed." }
Write-Host "This deploys Firestore rules and indexes to lumen-connect-fffb6."
if ((Read-Host "Type DEPLOY to confirm") -ne "DEPLOY") { throw "Deployment cancelled." }
firebase.cmd deploy --only "firestore:rules,firestore:indexes" --project lumen-connect-fffb6
if ($LASTEXITCODE -ne 0) { throw "Firebase deployment failed." }
if ($ProvisionOwner) { & "$PSScriptRoot\provision.ps1" -Mode owner }
Write-Host "Backend deployment completed. Enable GitHub Pages from main/root and verify the launch checklist."
