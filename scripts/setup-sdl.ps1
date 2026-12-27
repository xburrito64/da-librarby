# Downloads SDL3.dll (reads game controllers; SDL's own Windows build) into src-tauri/lib.
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/setup-sdl.ps1
$ErrorActionPreference = "Stop"
# Pinned to the version the app was tested with, and to exactly that file.
$version = "3.4.18"
$sha256 = "75c2c0fc74e7d1206aaedc22893a35887332f4f85f5c8b74fddc10d177985f2c"
$name = "SDL3-$version-win32-x64.zip"

$libDir = Join-Path $PSScriptRoot "..\src-tauri\lib"
$tmp = Join-Path ([IO.Path]::GetTempPath()) "sdl-$([guid]::NewGuid())"
New-Item -ItemType Directory -Force $libDir, $tmp | Out-Null
try {
    $archive = Join-Path $tmp $name
    Write-Host "Downloading $name ..."
    Invoke-WebRequest -UseBasicParsing "https://github.com/libsdl-org/SDL/releases/download/release-$version/$name" -OutFile $archive
    $got = (Get-FileHash $archive -Algorithm SHA256).Hash
    if ($got -ne $sha256) { throw "$name isn't the file it should be (SHA-256 $got)." }
    Expand-Archive $archive (Join-Path $tmp "out")
    Copy-Item (Join-Path $tmp "out\SDL3.dll") $libDir -Force
    Write-Host "Installed SDL3.dll into $((Resolve-Path $libDir).Path)"
} finally {
    Remove-Item -Recurse -Force $tmp
}
