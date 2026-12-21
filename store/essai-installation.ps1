# Essai sur la machine GitHub : signe une COPIE du paquet avec un certificat d'essai (même éditeur que le
# manifeste), l'installe comme le ferait le Store, et rend le nom de famille du paquet installé.
# Le paquet envoyé au Store reste celui non signé : le Store le signe lui-même.
param(
  [Parameter(Mandatory)] [string] $Paquet,
  [Parameter(Mandatory)] [string] $Publisher,
  [Parameter(Mandatory)] [string] $Nom
)
$ErrorActionPreference = 'Stop'
$cert = New-SelfSignedCertificate -Type Custom -Subject $Publisher -KeyUsage DigitalSignature `
  -FriendlyName 'BRIKO-RIDE essai Store' -CertStoreLocation 'Cert:\CurrentUser\My' `
  -TextExtension @('2.5.29.37={text}1.3.6.1.5.5.7.3.3', '2.5.29.19={text}')
$cer = Join-Path $env:RUNNER_TEMP 'essai-store.cer'
Export-Certificate -Cert $cert -FilePath $cer | Out-Null
Import-Certificate -FilePath $cer -CertStoreLocation 'Cert:\LocalMachine\TrustedPeople' | Out-Null

$copie = Join-Path $env:RUNNER_TEMP ("essai-" + [System.IO.Path]::GetFileName($Paquet))
Copy-Item $Paquet $copie -Force
$signtool = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\*\x64\signtool.exe' | Sort-Object FullName -Descending | Select-Object -First 1
& $signtool.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $copie
if ($LASTEXITCODE -ne 0) { throw 'signature d''essai impossible' }

Add-AppxPackage -Path $copie
$p = Get-AppxPackage -Name $Nom
if (-not $p) { throw "paquet $Nom non installé" }
"Installé : $($p.PackageFullName) dans $($p.InstallLocation)"
"FAMILLE=$($p.PackageFamilyName)" | Out-File -FilePath $env:GITHUB_ENV -Append
