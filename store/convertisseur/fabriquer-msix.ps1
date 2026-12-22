# Fabrique le paquet MSIX (non signé, pour le Microsoft Store) du convertisseur GPX à partir du dossier
# PyInstaller dist\ConvertisseurGPX. Usage :
#   fabriquer-msix.ps1 -Programme <dist\ConvertisseurGPX> -Version 1.14.0 -Identite <identite.json> -Sortie <fichier.msix>
param(
  [Parameter(Mandatory)] [string] $Programme,
  [Parameter(Mandatory)] [string] $Version,
  [Parameter(Mandatory)] [string] $Identite,
  [Parameter(Mandatory)] [string] $Assets,
  [Parameter(Mandatory)] [string] $Sortie
)
$ErrorActionPreference = 'Stop'
$id = Get-Content $Identite -Raw | ConvertFrom-Json

# Le Store exige une version à 4 nombres dont le dernier vaut 0.
$v = ($Version -split '\.' | Select-Object -First 3)
while ($v.Count -lt 3) { $v += '0' }
$version4 = ($v -join '.') + '.0'

$dossier = Join-Path $env:RUNNER_TEMP 'msix-convertisseur'
if (Test-Path $dossier) { Remove-Item $dossier -Recurse -Force }
Copy-Item $Programme $dossier -Recurse
New-Item -ItemType Directory -Path (Join-Path $dossier 'Assets') | Out-Null
Copy-Item (Join-Path $Assets '*.png') (Join-Path $dossier 'Assets')

function Xml([string] $s) { [System.Security.SecurityElement]::Escape($s) }
$m = Get-Content (Join-Path $PSScriptRoot 'AppxManifest.modele.xml') -Raw
$m = $m.Replace('{{NAME}}', (Xml $id.convertisseur.identityName)).Replace('{{PUBLISHER}}', (Xml $id.editeur.publisher))
$m = $m.Replace('{{VERSION}}', $version4).Replace('{{APPID}}', (Xml $id.convertisseur.applicationId))
$m = $m.Replace('{{DISPLAYNAME}}', (Xml $id.convertisseur.displayName)).Replace('{{PUBLISHERDISPLAYNAME}}', (Xml $id.editeur.publisherDisplayName))
[System.IO.File]::WriteAllText((Join-Path $dossier 'AppxManifest.xml'), $m, (New-Object System.Text.UTF8Encoding $false))

$kit = Get-ChildItem 'C:\Program Files (x86)\Windows Kits\10\bin\*\x64\makeappx.exe' | Sort-Object FullName -Descending | Select-Object -First 1
if (-not $kit) { throw 'makeappx.exe introuvable (Windows SDK)' }
& $kit.FullName pack /o /d $dossier /p $Sortie
if ($LASTEXITCODE -ne 0) { throw 'makeappx a échoué' }
"Paquet $Sortie (version $version4)"
