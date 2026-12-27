# Runs a separate dev copy of the app (identifier com.dalibrarby.dev, its own data folder) next to
# the installed one, with live reload, on port 1430 (1420 is often taken by another project's dev
# server), and with the web view's debugging port 9333 open for scripts/shot.mjs.
# Started from Claude's desktop app, its data lands in Claude's private LocalCache (a test library).
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/dev-copy.ps1   (output: .debug/dev-copy.log)
$root = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $root
New-Item -ItemType Directory -Force (Join-Path $root ".debug") | Out-Null
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=9333 --disable-backgrounding-occluded-windows --disable-features=CalculateNativeWinOcclusion,msWebOOUI,msPdfOOUI,msSmartScreenProtection"
npx tauri dev --config scripts/dev-copy.json *> (Join-Path $root ".debug\dev-copy.log")
