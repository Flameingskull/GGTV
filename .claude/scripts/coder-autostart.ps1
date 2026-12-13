# Restarts unattended coding after a reboot or logon (owner, 2026-12-13: the coder is for unattended coding; a reboot
# must not leave queued work idle). Run by the "Coder autostart" scheduled task at logon, once per project:
#   pwsh -NoProfile -File <repo>\.claude\scripts\coder-autostart.ps1 -Repo <repo>
# It only resumes work a build already queued: if the project's coder-queue holds no *.queue.json, or park.flag is
# set (parked on purpose), it does nothing. Otherwise it makes sure the shared model server answers on 127.0.0.1:8401
# (starting GGTV's llama-direct server if none runs and a CUDA device is visible), then starts that project's worker.
# Everything it does goes to <repo>\nimbalyst-local\coder-queue\autostart.log.
param([Parameter(Mandatory)] [string] $Repo,
      [string] $ModelStart = 'D:\User Gits\GGTV\GGTV\nimbalyst-local\llama-direct\start.ps1',
      [int] $ModelWaitMinutes = 10)
$ErrorActionPreference = 'Stop'
$queueDir = Join-Path $Repo 'nimbalyst-local\coder-queue'
$log = Join-Path $queueDir 'autostart.log'
function Write-Log([string] $m) { Add-Content -LiteralPath $log "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $m" }
function Test-Model { try { $null = Invoke-RestMethod -Uri 'http://127.0.0.1:8401/health' -TimeoutSec 5; $true } catch { $false } }

if (-not (Test-Path -LiteralPath $queueDir)) { exit 0 }
$queued = @(Get-ChildItem -LiteralPath $queueDir -Filter '*.queue.json' -ErrorAction SilentlyContinue)
if ($queued.Count -eq 0) { exit 0 }
if (Test-Path -LiteralPath (Join-Path $queueDir 'park.flag')) { Write-Log "parked (park.flag): $($queued.Count) job(s) left queued"; exit 0 }

$pidFile = Join-Path $queueDir 'worker.pid'
if (Test-Path -LiteralPath $pidFile) {
    $wp = "$(Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue)".Trim()
    if ($wp -match '^\d+$') {
        $p = Get-Process -Id ([int]$wp) -ErrorAction SilentlyContinue
        if ($p -and $p.ProcessName -match '^pwsh') { Write-Log "worker already running, pid $wp"; exit 0 }
    }
}

if (-not (Test-Model)) {
    if (-not (Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'")) {
        Write-Log "model server not answering; starting $ModelStart"
        $out = & pwsh -NoProfile -File $ModelStart 2>&1 | Out-String
        Write-Log $out.Trim()
    }
    $deadline = (Get-Date).AddMinutes($ModelWaitMinutes)
    while (-not (Test-Model) -and (Get-Date) -lt $deadline) { Start-Sleep -Seconds 10 }
    if (-not (Test-Model)) { Write-Log "model server still not answering after $ModelWaitMinutes min; worker not started, $($queued.Count) job(s) left queued"; exit 3 }
}

# Same launch as queue-orders.ps1 Start-Worker: through WMI, so the worker outlives this task.
$pwsh = (Get-Process -Id $PID).Path
$worker = Join-Path $Repo '.claude\scripts\coder-worker.ps1'
$r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{
    CommandLine = "`"$pwsh`" -NoProfile -WindowStyle Hidden -File `"$worker`""; CurrentDirectory = $Repo }
if ($r.ReturnValue -ne 0) { Write-Log "worker start failed (WMI $($r.ReturnValue))"; exit 4 }
Write-Log "worker started for $($queued.Count) queued job(s)"
exit 0
