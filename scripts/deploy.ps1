param([switch]$ProvisionOwner)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
node scripts/check.cjs
if ($LASTEXITCODE -ne 0) { throw "Source validation failed." }
node --test scripts/onboarding-test.cjs scripts/personnel-workflow-test.cjs scripts/digital-packets-test.cjs scripts/onboarding-ui-test.cjs scripts/paperwork-print-test.cjs scripts/staff-inventory-ui-test.cjs scripts/bulk-invite-test.cjs scripts/department-roster-ui-test.cjs
if ($LASTEXITCODE -ne 0) { throw "Personnel workflow validation tests failed." }
if (-not (Get-Command firebase.cmd -ErrorAction SilentlyContinue)) { throw "Install Firebase CLI: npm.cmd install -g firebase-tools" }
firebase.cmd login
if ($LASTEXITCODE -ne 0) { throw "Firebase login failed." }
Write-Host "Deploying rules, indexes and Functions to lumen-connect-fffb6 requires an authorized account and appropriate billing."
Write-Host "Complete emulator and staging checks in LAUNCH-CHECKLIST.md before proceeding."
if ((Read-Host "Type DEPLOY to confirm") -ne "DEPLOY") { throw "Deployment cancelled." }
npm.cmd --prefix functions install
if ($LASTEXITCODE -ne 0) { throw "Function dependency installation failed." }
firebase.cmd deploy --only "firestore:rules,firestore:indexes,functions" --project lumen-connect-fffb6
if ($LASTEXITCODE -ne 0) { throw "Firebase deployment failed; inspect each deployed component before retrying." }
if ($ProvisionOwner) { & "$PSScriptRoot\provision.ps1" -Mode owner }
Write-Host "Backend deployment completed. Verify production authorization and GitHub Pages release before use."


