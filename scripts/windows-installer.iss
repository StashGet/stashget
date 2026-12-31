[Setup]
AppId=com.stashget.desktop
AppName=Stashget
AppVersion={#AppVersion}
AppPublisher=StashGet
DefaultDirName={localappdata}\Programs\Stashget
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableProgramGroupPage=yes
WizardStyle=modern
UninstallDisplayIcon={app}\Stashget.exe
ChangesAssociations=yes
Compression=lzma2/fast
SolidCompression=yes
OutputDir=..\build
OutputBaseFilename=Stashget-Windows-x64-Setup

[Files]
Source: "..\build\Stashget-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Stashget"; Filename: "{app}\Stashget.exe"

[Registry]
Root: HKCU; Subkey: "Software\Classes\stashget"; ValueType: string; ValueData: "URL:Stashget"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\stashget"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\stashget\shell\open\command"; ValueType: string; ValueData: """{app}\Stashget.exe"" -- ""%1"""

[Run]
Filename: "{app}\Stashget.exe"; Description: "Launch Stashget"; Flags: postinstall nowait skipifsilent
