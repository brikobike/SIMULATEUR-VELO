; Installeur Windows (Inno Setup 6) du convertisseur GPX -> BRIKO-RIDE ULTRA
#define AppVer GetEnv("APP_VERSION")
[Setup]
AppId={{6C1E8D1A-5B0B-4C8E-9C1F-3F0D2A7B9E41}
AppName=BRIKO-RIDE ULTRA - Convertisseur GPX
AppVersion={#AppVer}
AppPublisher=BRIKO-RIDE
AppCopyright=(c) 2026 BRIKO-RIDE ULTRA
DefaultDirName={localappdata}\Programs\Convertisseur GPX Simulateur velo
DefaultGroupName=BRIKO-RIDE ULTRA
PrivilegesRequired=lowest
OutputDir=..\dist-installer
OutputBaseFilename=Installer-ConvertisseurGPX
SetupIconFile=icone.ico
UninstallDisplayIcon={app}\ConvertisseurGPX.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
DisableProgramGroupPage=yes
; jamais de redémarrage de Windows : le programme en cours est fermé avant la mise à jour
AlwaysRestart=no
RestartIfNeededByRun=no
CloseApplications=force
RestartApplications=no
ShowLanguageDialog=auto

[Languages]
Name: "fr"; MessagesFile: "compiler:Languages\French.isl"
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "de"; MessagesFile: "compiler:Languages\German.isl"
Name: "it"; MessagesFile: "compiler:Languages\Italian.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[Files]
Source: "dist\ConvertisseurGPX\*"; DestDir: "{app}"; Flags: recursesubdirs ignoreversion

[Icons]
Name: "{autoprograms}\Convertisseur GPX BRIKO-RIDE ULTRA"; Filename: "{app}\ConvertisseurGPX.exe"
Name: "{autodesktop}\Convertisseur GPX BRIKO-RIDE"; Filename: "{app}\ConvertisseurGPX.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\ConvertisseurGPX.exe"; Description: "{cm:LaunchProgram,Convertisseur GPX}"; Flags: nowait postinstall skipifsilent
; mise à jour automatique (installeur lancé en silencieux par le convertisseur) : on le rouvre
Filename: "{app}\ConvertisseurGPX.exe"; Flags: nowait; Check: WizardSilent

[InstallDelete]
; anciens raccourcis (avant le nom BRIKO-RIDE ULTRA)
Type: files; Name: "{autoprograms}\Convertisseur GPX (Simulateur vélo).lnk"
Type: files; Name: "{autodesktop}\Convertisseur GPX.lnk"
