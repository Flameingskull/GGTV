<#
.SYNOPSIS
  Parks the local coder cleanly: no order is cut off, nothing queued is lost, and the next build or /continue picks
  it up without guessing.

.DESCRIPTION
  Owner, 2026-12-13: this machine and its model aren't dedicated to dev work, so the coder must be able to stop at any
  time and leave a clean state. park.ps1:
    1. sets nimbalyst-local/coder-queue/park.flag: run-orders.ps1 starts no further order and queues the ones it
       hasn't run again (job <id>-p); the worker starts no job and ends;
    2. waits for the order running now to finish, bounded by -WaitMinutes (an order's own timeout is 60 minutes);
    3. with -Unload, stops the model server too, only once no coder runs here and no other project's coder runs
       (they share the model): the direct server by its pid file, else Studio's loaded model through its API;
    4. writes nimbalyst-local/parked.md: when, why, the jobs still queued, and the model's state.
  Unload only when parking for the owner (they need the machine) or when nothing is left queued, never routinely.

  To go on: queueing new work clears the flag, or `queue-orders.ps1 -Resume` (clears it and runs what is queued).
  If the model was unloaded, start it first: nimbalyst-local/llama-direct/start.ps1, then coder-preflight.ps1.

  Exit codes: 0 parked; 6 an order was still running when the wait ran out (the flag stays: it parks when that order
  ends; run park.ps1 again to unload); 2 parked, but the model couldn't be unloaded (said why).

.EXAMPLE
  pwsh -NoProfile -File .claude/scripts/park.ps1 -Reason "usage limit; resume after 19:00"
  pwsh -NoProfile -File .claude/scripts/park.ps1 -Unload -Reason "owner needs the machine"
#>
[CmdletBinding()]
param(
    [switch] $Unload,
    [string] $Reason = 'parked',
    [int] $WaitMinutes = 65
)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
Set-Location -LiteralPath $repo
$queueDir = Join-Path $repo 'nimbalyst-local\coder-queue'
New-Item -ItemType Directory $queueDir -Force | Out-Null
$parkFlag = Join-Path $queueDir 'park.flag'
$pidFile = Join-Path $queueDir 'worker.pid'
$parkedMd = Join-Path $repo 'nimbalyst-local\parked.md'

function Get-WorkerPid {
    if (-not (Test-Path -LiteralPath $pidFile)) { return $null }
    $id = "$(Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue)".Trim()
    if ($id -notmatch '^\d+$') { return $null }
    $proc = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -match '^pwsh') { return [int]$id }
    $null
}

# 1. The flag.
$since = Get-Date -Format 'yyyy-MM-dd HH:mm'
if (-not (Test-Path -LiteralPath $parkFlag)) { Set-Content -LiteralPath $parkFlag "$since, $Reason" }

# 2. Wait for the order running now. The worker ends once its job has stopped at the flag.
$deadline = (Get-Date).AddMinutes($WaitMinutes)
$waited = $false
while ((Get-WorkerPid) -or @(Get-ChildItem -LiteralPath $queueDir -Filter '*.running.json').Count -gt 0) {
    if ((Get-Date) -gt $deadline) {
        Write-Output "PARK: an order is still running after $WaitMinutes min. The flag stays set: the coder parks when it ends. Run park.ps1 again to check$(if ($Unload) { ' and unload' })."
        exit 6
    }
    if (-not $waited) { Write-Output 'PARK: waiting for the worker to stop (after the order running now, if any)...'; $waited = $true }
    Start-Sleep -Seconds 10
}

$queued = @(Get-ChildItem -LiteralPath $queueDir -Filter '*.queue.json' | Sort-Object Name | ForEach-Object {
    $job = Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json
    $what = if ($job.args.Queue) { $job.args.Queue } elseif ($job.args.Orders) { "$(@($job.args.Orders -split '[,;]\s*').Count) order(s) from $((@($job.args.Orders -split '[,;]\s*'))[0])" } else { "$($job.args.Dir) item $($job.args.Item)" }
    "- $($_.Name -replace '\.queue\.json$', '')$(if ($job.after) { " (after $($job.after))" }): $what"
})

# 3. The model.
function Get-ModelState {
    $servers = @(Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'")
    if ($servers.Count -eq 0) { return 'not loaded (no llama-server running)' }
    "loaded (llama-server pid $(($servers | ForEach-Object ProcessId) -join ', '))"
}
$exitCode = 0
$modelNote = $null
if ($Unload) {
    # Any coder still running belongs to another project here (this one's worker has ended): leave the model.
    $others = @(Get-CimInstance Win32_Process -Filter "Name='pwsh.exe'" | Where-Object { $_.CommandLine -match 'coder-worker\.ps1|local-coder\.ps1|run-orders\.ps1' })
    $opencode = @(Get-CimInstance Win32_Process | Where-Object { $_.Name -match '^opencode' })
    if ($others.Count -gt 0 -or $opencode.Count -gt 0) {
        $modelNote = "left loaded: another coder is running (pid $((@($others) + @($opencode) | ForEach-Object ProcessId) -join ', '))"
        $exitCode = 2
    } else {
        # The direct server (started by llama-direct/start.ps1, possibly from another project's folder, since the
        # projects share it): its pid file here, else the llama-server serving port 8401.
        $directPid = Join-Path $repo 'nimbalyst-local\llama-direct\server.pid'
        $stopped = $false
        $sp = if (Test-Path -LiteralPath $directPid) { "$(Get-Content -LiteralPath $directPid -Raw)".Trim() } else { '' }
        if ($sp -notmatch '^\d+$' -or -not (Get-Process -Id ([int]$sp) -ErrorAction SilentlyContinue)) {
            $sp = "$((Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'" | Where-Object { $_.CommandLine -match '--port\s+8401\b' } | Select-Object -First 1).ProcessId)"
        }
        if ($sp -match '^\d+$') {
            $proc = Get-Process -Id ([int]$sp) -ErrorAction SilentlyContinue
            if ($proc -and $proc.ProcessName -eq 'llama-server') {
                Stop-Process -Id $proc.Id -Force
                $proc.WaitForExit(30000) | Out-Null
                $modelNote = "unloaded: stopped the direct server (pid $($proc.Id))"
                $stopped = $true
            }
        }
        if (-not $stopped -and @(Get-CimInstance Win32_Process -Filter "Name='llama-server.exe'").Count -gt 0) {
            # Studio's own copy: unload through its API, with its agent key.
            try {
                $keyFile = Join-Path $HOME '.unsloth\studio\auth\agent_api_key.json'
                $key = Get-Content -LiteralPath $keyFile -Raw | ConvertFrom-Json
                $token = $key.servers.'http://127.0.0.1:8888'.minted[0]
                if (-not $token) { $token = @($key.minted)[0] }
                Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:8888/api/inference/unload' -Headers @{ Authorization = "Bearer $token" } -TimeoutSec 60 | Out-Null
                $modelNote = "unloaded through Studio's API"
            } catch {
                $modelNote = "NOT unloaded: Studio's unload failed ($($_.Exception.Message)). Unload it in Studio."
                $exitCode = 2
            }
        }
        if (-not $modelNote) { $modelNote = 'nothing to unload' }
    }
}
$modelState = Get-ModelState
if ($modelNote) { $modelState = "$modelState; $modelNote" }

# 4. The record.
$startHint = if (Test-Path -LiteralPath (Join-Path $repo 'nimbalyst-local\llama-direct\start.ps1')) {
    '`pwsh -NoProfile -File nimbalyst-local/llama-direct/start.ps1`'
} else { 'start it as nimbalyst-local/coder-gpu.md records (the direct server is started from the GGTV folder)' }
$md = @(
    '# Coder parked',
    '',
    "- Parked: $since. Reason: $Reason.",
    "- Model: $modelState.",
    "- Jobs still queued (they run in this order when work resumes):",
    $(if ($queued.Count) { $queued } else { '  none' }),
    '',
    'To go on: queueing new work clears the flag, or `pwsh -NoProfile -File .claude/scripts/queue-orders.ps1 -Resume`.',
    "If the model was unloaded, first $startHint, then coder-preflight.ps1."
)
Set-Content -LiteralPath $parkedMd $md
Write-Output "PARK: parked $since. $($queued.Count) job(s) still queued. Model: $modelState."
Write-Output 'PARK: nimbalyst-local/parked.md'
exit $exitCode
