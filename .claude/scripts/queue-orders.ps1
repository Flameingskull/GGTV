<#
.SYNOPSIS
  Hands work orders to the coder worker, starting it if none is running, and optionally waits for the result.

.DESCRIPTION
  Owner, 2026-11-27, bounded since 2026-12-13 by "One window" (build-core): a usage limit must not stop the orders a
  build's plan queued, and builds queue only those orders. Builds queue orders here instead of
  running run-orders.ps1 as a background task of their session. The worker (coder-worker.ps1) runs them in a process
  no Claude session owns, so a usage limit, a restart or a closed session doesn't stop them. See coder-worker.ps1 for
  the queue's files.

  Takes the same arguments as run-orders.ps1 (-Dir/-Item, -Orders, -Queue, -Model, -Variant, -TimeoutMinutes) and
  prints the job's id. Paths are best given repo-relative. Then:
    -Wait          wait for this job (up to -WaitMinutes), then print run-orders.ps1's summary and exit with its code;
    -WaitFor <id>  wait for a job queued earlier (after a session ended, or a wait ran out);
    -After <id>    run this job only once job <id> has finished clean (exit 0). Work queued ahead builds on the
                   work before it: give -After whenever it does. If <id> stopped, this job is held (it stays queued
                   and never runs on top of the stopped work), while jobs that don't depend on it carry on.
    -Status        show the worker, the jobs queued and running, and the last jobs done.
    -Resume        after park.ps1: clear the park flag and start the worker on what is still queued.
  Queueing a job also clears the park flag (owner, 2026-12-13): new work means the coder is wanted again.

  Exit codes: run-orders.ps1's own (0 clean, 1 an item stopped, 3 no model, 4 nothing to run, 8 parked: the rest is
  queued as the job "continued" names); 5 the job was interrupted (check the last order's patch before queueing
  again); 6 still running when the wait ran out (wait again with -WaitFor); 7 the worker couldn't be started; 9 the
  job is held (its -After job stopped); 10 the coder is parked, so the job waits (-Resume to go on).

.EXAMPLE
  pwsh -NoProfile -File .claude/scripts/queue-orders.ps1 -Dir nimbalyst-local/work-orders/<version> -Item 13 -Wait
  pwsh -NoProfile -File .claude/scripts/queue-orders.ps1 -Orders "nimbalyst-local/work-orders/<version>/13-4-fix1.md" -Wait
  pwsh -NoProfile -File .claude/scripts/queue-orders.ps1 -WaitFor 20261127-143012-13
  pwsh -NoProfile -File .claude/scripts/queue-orders.ps1 -Status
#>
[CmdletBinding()]
param(
    [string] $Dir,
    [string] $Item,
    [string] $Orders,
    [string] $Queue,
    [string] $Model,
    [string] $Variant,
    [int] $TimeoutMinutes = 0,
    [string] $Name,
    [string] $After,
    [switch] $Wait,
    [string] $WaitFor,
    [switch] $Status,
    [switch] $Resume,
    [int] $WaitMinutes = 110
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
Set-Location -LiteralPath $repo
$queueDir = Join-Path $repo 'nimbalyst-local\coder-queue'
New-Item -ItemType Directory $queueDir -Force | Out-Null
$pidFile = Join-Path $queueDir 'worker.pid'
$parkFlag = Join-Path $queueDir 'park.flag'

function Clear-Park([string] $why) {
    if (-not (Test-Path -LiteralPath $parkFlag)) { return }
    Remove-Item -LiteralPath $parkFlag -Force
    $parkedMd = Join-Path $repo 'nimbalyst-local\parked.md'
    if (Test-Path -LiteralPath $parkedMd) { Add-Content -LiteralPath $parkedMd "`n- Unparked $(Get-Date -Format 'yyyy-MM-dd HH:mm'): $why." }
    Write-Output "QUEUE-ORDERS: park flag cleared ($why)."
}

# A job's result, following parked jobs to the job that carries their rest: $null while not finished.
function Get-Outcome([string] $id) {
    for ($i = 0; $i -lt 20; $i++) {
        $donePath = Join-Path $queueDir "$id.done.json"
        if (-not (Test-Path -LiteralPath $donePath)) { return $null }
        $done = Get-Content -LiteralPath $donePath -Raw | ConvertFrom-Json
        if ([int]$done.exit -eq 8 -and $done.continued) { $id = $done.continued; continue }
        return $done
    }
    $null
}

function Get-WorkerPid {
    if (-not (Test-Path -LiteralPath $pidFile)) { return $null }
    $id = "$(Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue)".Trim()
    if ($id -notmatch '^\d+$') { return $null }
    $proc = Get-Process -Id ([int]$id) -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -match '^pwsh') { return [int]$id }
    $null
}

function Start-Worker {
    if (Get-WorkerPid) { return $true }
    # Through WMI, so the worker's parent is the WMI service, not this session: it isn't in the session's process
    # tree (or its job object) and outlives it.
    $pwsh = (Get-Process -Id $PID).Path
    $worker = Join-Path $repo '.claude\scripts\coder-worker.ps1'
    $cmd = "`"$pwsh`" -NoProfile -WindowStyle Hidden -File `"$worker`""
    $r = Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{ CommandLine = $cmd; CurrentDirectory = $repo }
    if ($r.ReturnValue -ne 0) { return $false }
    for ($i = 0; $i -lt 30; $i++) { Start-Sleep -Milliseconds 500; if (Get-WorkerPid) { return $true } }
    $false
}

function Show-Done([string] $id) {
    $done = Get-Content -LiteralPath (Join-Path $queueDir "$id.done.json") -Raw | ConvertFrom-Json
    Write-Output "QUEUE-ORDERS: $id finished $($done.finished), exit $($done.exit) ($($done.note))."
    if ($done.continued) { Write-Output "QUEUE-ORDERS: the rest is job $($done.continued); wait on it with -WaitFor $($done.continued)." }
    # run-orders.ps1's own summary: its last lines.
    @($done.output) | Where-Object { $_ } | Select-Object -Last 15 | ForEach-Object { Write-Output $_ }
    exit [int]$done.exit
}

function Wait-QueuedJob([string] $id) {
    $deadline = (Get-Date).AddMinutes($WaitMinutes)
    $donePath = Join-Path $queueDir "$id.done.json"
    while (-not (Test-Path -LiteralPath $donePath)) {
        $known = @(Get-ChildItem -LiteralPath $queueDir -Filter "$id.*").Count -gt 0
        if (-not $known) { Write-Output "QUEUE-ORDERS: no job $id."; exit 4 }
        # A queued job with no worker (it stopped after exit 3, or was never started): start one, unless parked.
        if (-not (Get-WorkerPid) -and (Test-Path -LiteralPath (Join-Path $queueDir "$id.queue.json"))) {
            if (Test-Path -LiteralPath $parkFlag) { Write-Output "QUEUE-ORDERS: the coder is parked; $id waits. Go on with -Resume."; exit 10 }
            if (-not (Start-Worker)) { Write-Output 'QUEUE-ORDERS: the worker could not be started.'; exit 7 }
        }
        # Held: it waits for a job that stopped, so it won't run until it is queued again.
        $queuedPath = Join-Path $queueDir "$id.queue.json"
        if (Test-Path -LiteralPath $queuedPath) {
            $job = Get-Content -LiteralPath $queuedPath -Raw | ConvertFrom-Json
            $prereq = if ($job.after) { Get-Outcome $job.after } else { $null }
            if ($prereq -and [int]$prereq.exit -ne 0) {
                Write-Output "QUEUE-ORDERS: $id is held: it runs after $($job.after), which stopped. Fix that, then queue this work again."
                exit 9
            }
        }
        if ((Get-Date) -gt $deadline) {
            Write-Output "QUEUE-ORDERS: $id still running after $WaitMinutes min. The worker carries on; wait again with -WaitFor $id."
            exit 6
        }
        Start-Sleep -Seconds 15
    }
    Show-Done $id
}

if ($Status) {
    $workerPid = Get-WorkerPid
    Write-Output "Worker: $(if ($workerPid) { "running, pid $workerPid" } else { 'not running' })"
    if (Test-Path -LiteralPath $parkFlag) { Write-Output "Parked: $("$(Get-Content -LiteralPath $parkFlag -Raw)".Trim()) (nimbalyst-local/parked.md; -Resume to go on)" }
    foreach ($kind in 'running', 'queue') {
        Get-ChildItem -LiteralPath $queueDir -Filter "*.$kind.json" | Sort-Object Name |
            ForEach-Object { Write-Output "$($kind -replace 'queue', 'queued'): $($_.Name -replace "\.$kind\.json$", '')" }
    }
    Get-ChildItem -LiteralPath $queueDir -Filter '*.done.json' | Sort-Object Name | Select-Object -Last 5 | ForEach-Object {
        $d = Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json
        Write-Output "done: $($d.id), exit $($d.exit) ($($d.note)), $($d.finished)"
    }
    exit 0
}

if ($Resume) {
    Clear-Park 'resumed with -Resume'
    $queued = @(Get-ChildItem -LiteralPath $queueDir -Filter '*.queue.json').Count
    if ($queued -eq 0) { Write-Output 'QUEUE-ORDERS: nothing queued; the worker starts when work is queued.'; exit 0 }
    if (-not (Start-Worker)) { Write-Output 'QUEUE-ORDERS: the worker could not be started.'; exit 7 }
    Write-Output "QUEUE-ORDERS: $queued job(s) queued; worker pid $(Get-WorkerPid)."
    exit 0
}

if ($WaitFor) { Wait-QueuedJob $WaitFor }

# Queue a job.
$jobArgs = [ordered]@{}
foreach ($p in 'Dir', 'Item', 'Orders', 'Queue', 'Model', 'Variant') {
    $v = Get-Variable -Name $p -ValueOnly
    if ($v) { $jobArgs[$p] = ($v -replace '\\', '/') }
}
if ($TimeoutMinutes -gt 0) { $jobArgs['TimeoutMinutes'] = $TimeoutMinutes }
if (-not ($jobArgs.Contains('Queue') -or $jobArgs.Contains('Orders') -or ($jobArgs.Contains('Dir') -and $jobArgs.Contains('Item')))) {
    Write-Output 'QUEUE-ORDERS: nothing to queue. Give -Dir and -Item, -Orders, or -Queue (or -WaitFor, -Status).'
    exit 4
}
if (-not $Name) {
    $Name = if ($Item) { $Item } elseif ($Queue) { [IO.Path]::GetFileNameWithoutExtension($Queue) } else { [IO.Path]::GetFileNameWithoutExtension(($Orders -split '[,;\s]+')[0]) }
}
$Name = $Name -replace '[^A-Za-z0-9._-]', '-'
$id = "$(Get-Date -Format 'yyyyMMdd-HHmmss')-$Name"
while (@(Get-ChildItem -LiteralPath $queueDir -Filter "$id.*").Count -gt 0) { Start-Sleep -Seconds 1; $id = "$(Get-Date -Format 'yyyyMMdd-HHmmss')-$Name" }
[ordered]@{ args = $jobArgs; after = $After; queued = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') } | ConvertTo-Json -Depth 3 |
    Set-Content -LiteralPath (Join-Path $queueDir "$id.queue.json")
Clear-Park "work queued: $id"
$ahead = @(Get-ChildItem -LiteralPath $queueDir -Filter '*.queue.json').Count - 1 + @(Get-ChildItem -LiteralPath $queueDir -Filter '*.running.json').Count
if (-not (Start-Worker)) { Write-Output "QUEUE-ORDERS: queued $id, but the worker could not be started."; exit 7 }
Write-Output "QUEUE-ORDERS: queued $id ($ahead job(s) ahead of it). Worker pid $(Get-WorkerPid)."
if ($Wait) { Wait-QueuedJob $id }
exit 0
