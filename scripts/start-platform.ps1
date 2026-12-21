$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$taskRoot = (Get-Location).Path
New-Item -ItemType Directory -Force -Path '.codex/logs' | Out-Null
# Stop only the creator worker and bridge. n8n and Ollama retain their own lifecycles.
$supervisorPids = New-Object 'System.Collections.Generic.HashSet[int]'
$listenerPids = New-Object 'System.Collections.Generic.HashSet[int]'
if (Test-Path '.codex/logs/platform-supervisor.pid') {
    $raw = (Get-Content '.codex/logs/platform-supervisor.pid' -ErrorAction SilentlyContinue | Select-Object -First 1)
    $supervisorPid = 0
    if ([int]::TryParse([string]$raw, [ref]$supervisorPid)) {
        $info = Get-CimInstance Win32_Process -Filter "ProcessId=$supervisorPid" -ErrorAction SilentlyContinue
        if ($info -and $info.Name -eq 'node.exe' -and (-not $info.CommandLine -or $info.CommandLine -match 'platform-supervisor\.mjs')) {
            [void]$supervisorPids.Add($supervisorPid)
        }
    }
}
# Older supervisors can lack a visible CommandLine to this shell. They are still
# identified by owning the recorded platform ports or by supervising the worker.
Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.CommandLine -match 'platform-supervisor\.mjs' } | ForEach-Object { [void]$supervisorPids.Add([int]$_.ProcessId) }
foreach ($port in 8788,8790) {
    $connections = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq $port }
    foreach ($listener in $connections) {
        $info = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" -ErrorAction SilentlyContinue
        if (-not $info -or $info.Name -ne 'node.exe') { continue }
        $listenerPids.Add([int]$info.ProcessId) | Out-Null
        $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($info.ParentProcessId)" -ErrorAction SilentlyContinue
        if ($parent -and $parent.Name -eq 'node.exe' -and ($parent.CommandLine -match 'platform-supervisor\.mjs' -or -not $parent.CommandLine)) {
            [void]$supervisorPids.Add([int]$parent.ProcessId)
        }
    }
}
foreach ($pidToStop in $supervisorPids) { Stop-Process -Id $pidToStop -Force -ErrorAction SilentlyContinue }
foreach ($pidToStop in $listenerPids) { Stop-Process -Id $pidToStop -Force -ErrorAction SilentlyContinue }
# Wait briefly for the stopped processes to release the listening ports.
for ($attempt = 0; $attempt -lt 20; $attempt++) {
    $busy = Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -in 8788,8790 -and $listenerPids.Contains([int]$_.OwningProcess) }
    if (-not $busy) { break }
    Start-Sleep -Milliseconds 250
}
$supervisor = Start-Process -FilePath (Get-Command node.exe).Source -ArgumentList 'scripts/platform-supervisor.mjs' -WorkingDirectory $taskRoot -WindowStyle Hidden -RedirectStandardOutput "$taskRoot/.codex/logs/platform-supervisor.stdout.log" -RedirectStandardError "$taskRoot/.codex/logs/platform-supervisor.stderr.log" -PassThru
$supervisor.Id | Set-Content '.codex/logs/platform-supervisor.pid'
Write-Output "Creator worker supervisor started (PID $($supervisor.Id))."
