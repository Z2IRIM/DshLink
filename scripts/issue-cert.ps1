param(
  [string[]]$DnsNames = @(),
  [string[]]$IpAddresses = @(),
  [string]$SanList = '',
  [string]$ConfigPath = '',
  [string]$PfxPath = '',
  [string]$CerPath = '',
  [int]$ValidityDays = 730,
  [switch]$ExplicitSan
)

$ErrorActionPreference = 'Stop'
if (-not $ConfigPath) {
  $homeDir = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME '.dsh' }
  $ConfigPath = Join-Path $homeDir 'lan-remote.json'
}
if (-not (Test-Path -LiteralPath $ConfigPath)) { throw "Config not found: $ConfigPath" }
$config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
if (-not $config.tls -or -not $config.tls.pfxFile) { throw "config.tls.pfxFile is required in $ConfigPath" }
if ($ValidityDays -lt 1 -or $ValidityDays -gt 3650) { throw 'ValidityDays must be an integer from 1 to 3650' }

$root = Get-ChildItem Cert:\CurrentUser\My |
  Where-Object { $_.Subject -eq 'CN=DSH LAN Remote Root CA' -and $_.HasPrivateKey } |
  Sort-Object NotAfter -Descending |
  Select-Object -First 1
if (-not $root) { throw 'Root CA "CN=DSH LAN Remote Root CA" with private key not found in Cert:\CurrentUser\My' }

$san = [System.Collections.Generic.List[string]]::new()
function Add-HostValue([string]$value) {
  $text = $value.Trim().TrimEnd('.')
  if (-not $text) { return }
  $parsed = $null
  if ($text -match '^[0-9.]+$' -and [System.Net.IPAddress]::TryParse($text, [ref]$parsed)) {
    $entry = "IPAddress=$text"
  } elseif ($text -match '^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$') {
    $entry = "DNS=$text"
  } else {
    Write-Warning "Skipping unsupported SAN value: $text"
    return
  }
  if (-not $san.Contains($entry)) { $san.Add($entry) }
}
function Add-Authority([string]$authority) {
  $text = $authority.Trim().ToLowerInvariant()
  if (-not $text) { return }
  if ($text.StartsWith('[')) {
    $end = $text.IndexOf(']')
    if ($end -gt 0) { Add-HostValue $text.Substring(1, $end - 1) }
    return
  }
  if (($text -match '^[^:]+:[0-9]+$') -or ($text -match '^[0-9.]+$')) {
    Add-HostValue ($text -replace ':[0-9]+$', '')
  } else {
    Add-HostValue $text
  }
}

# SANs implied by the config unless the caller supplied an explicit list.
if (-not $ExplicitSan) {
  Add-HostValue ([string]$config.host)
  if ($config.publicUrl) {
    try { Add-Authority ([Uri]$config.publicUrl).Host } catch { Write-Warning "Invalid publicUrl: $($config.publicUrl)" }
  }
  foreach ($item in @($config.extraHosts)) { if ($item) { Add-Authority ([string]$item) } }
  foreach ($item in @($config.domains)) { if ($item) { Add-HostValue ([string]$item) } }
}
foreach ($name in $DnsNames) { if ($name) { Add-HostValue ([string]$name) } }
foreach ($ip in $IpAddresses) { if ($ip) { Add-HostValue ([string]$ip) } }
if ($SanList) {
  # -File invocation cannot bind PowerShell arrays element-wise, so the
  # plugin passes the whole SAN list as one delimiter-separated string.
  foreach ($entry in @($SanList -split '[\s,;]+')) { if ($entry) { Add-HostValue ([string]$entry) } }
}
if ($san.Count -eq 0) { throw 'No SAN entries collected' }

$text = ($san -join '&')
$leaf = New-SelfSignedCertificate `
  -Subject 'CN=DSH LAN Remote' `
  -CertStoreLocation 'Cert:\CurrentUser\My' `
  -Signer $root `
  -KeyExportPolicy Exportable `
  -KeyAlgorithm RSA `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -TextExtension @("2.5.29.17={text}$text") `
  -NotAfter (Get-Date).AddDays($ValidityDays) `
  -FriendlyName 'DSH LAN Remote Server'

$password = ConvertTo-SecureString -String ([string]$config.tls.passphrase) -AsPlainText -Force
if (-not $PfxPath) { $PfxPath = [string]$config.tls.pfxFile }
if (-not $CerPath) { $CerPath = Join-Path (Split-Path -Parent $PfxPath) 'server.cer' }
foreach ($outFile in @($PfxPath, $CerPath)) {
  $outDir = Split-Path -Parent $outFile
  if ($outDir -and -not (Test-Path -LiteralPath $outDir)) { New-Item -ItemType Directory -Force -Path $outDir | Out-Null }
}
Export-PfxCertificate -Cert $leaf -FilePath $PfxPath -Password $password -Force | Out-Null
Export-Certificate -Cert $leaf -FilePath $CerPath -Force | Out-Null

Write-Output "Issued leaf $($leaf.Thumbprint) signed by $($root.Thumbprint)"
Write-Output "SAN: $text"
Write-Output "PFX: $PfxPath"
Write-Output "Cert: $CerPath"
