# Stops the dev copy started by dev-copy.ps1, and nothing else: its app (src-tauri\target\debug),
# the cargo processes that started it, and the dev server on port 1430 with its npm parent.
# The installed app and other projects' dev servers (e.g. on port 1420) are left alone.
# (Never pick processes by matching text in their command lines: that also hits the shell running the
# search.)
# Usage:  powershell -ExecutionPolicy Bypass -File scripts/dev-copy-stop.ps1
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$all = Get-CimInstance Win32_Process
$stop = @()
foreach ($app in $all | Where-Object { $_.ExecutablePath -eq (Join-Path $root "src-tauri\target\debug\da-librarby.exe") }) {
    $stop += $app.ProcessId
    $p = $all | Where-Object ProcessId -eq $app.ParentProcessId
    while ($p -and $p.Name -eq "cargo.exe") {
        $stop += $p.ProcessId
        $p = $all | Where-Object ProcessId -eq $p.ParentProcessId
    }
}
foreach ($c in Get-NetTCPConnection -LocalPort 1430 -State Listen -ErrorAction SilentlyContinue) {
    $p = $all | Where-Object ProcessId -eq $c.OwningProcess
    while ($p -and $p.Name -in @("node.exe", "cmd.exe")) {
        $stop += $p.ProcessId
        $p = $all | Where-Object ProcessId -eq $p.ParentProcessId
    }
}
$stop = $stop | Select-Object -Unique
if ($stop) {
    Stop-Process -Id $stop -Force -ErrorAction SilentlyContinue
    Write-Host "Stopped: $($stop -join ', ')"
} else {
    Write-Host "The dev copy isn't running."
}
