param([ValidateSet("owner","staff")][string]$Mode="owner")
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
$Project = "lumen-connect-fffb6"
if (-not (Get-Command gcloud.cmd -ErrorAction SilentlyContinue)) { throw "Install Google Cloud CLI first." }
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) { throw "Install Node.js first." }
gcloud.cmd auth application-default login --project $Project
if ($LASTEXITCODE -ne 0) { throw "Google authentication failed." }
gcloud.cmd auth application-default set-quota-project $Project
if ($LASTEXITCODE -ne 0) { throw "Quota project setup failed." }
npm.cmd install --prefix scripts
if ($LASTEXITCODE -ne 0) { throw "Dependency installation failed." }
$Email = Read-Host "Account email"
$Name = Read-Host "Display name"
$Secret = Read-Host "Password for NEW account (existing password is preserved)" -AsSecureString
$Ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($Secret)
try {
  $Password = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Ptr)
  $oldEncoding = $OutputEncoding
  $OutputEncoding = New-Object System.Text.UTF8Encoding($false)
  @{ mode=$Mode; email=$Email; name=$Name; password=$Password } | ConvertTo-Json -Compress | node scripts/provision.cjs
  if ($LASTEXITCODE -ne 0) { throw "Provisioning failed." }
} finally {
  $OutputEncoding = $oldEncoding
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Ptr)
  Remove-Variable Password -ErrorAction SilentlyContinue
}
