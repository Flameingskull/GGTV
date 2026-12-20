<#
.SYNOPSIS
  Runs the coder's queued work, one job at a time, in a process of its own that no Claude session owns.

.DESCRIPTION
  Owner, 2026-11-27, bounded since 2026-12-13 by "One window" (build-core): a usage limit must not stop the orders a
  build's plan queued, and builds queue only those orders. A queue that runs as a background task
  of a Claude session dies with that session (a usage limit, a restart, its time cap), and nothing new is queued
  while Claude is paused. So builds don't run run-orders.ps1 themselves: they hand it to this worker with
  queue-orders.ps1, which also starts the worker when none is running. The worker is started through WMI, so it isn't
  in the Claude session's process tree and outlives it.

  The queue is nimbalyst-local/coder-queue/ (ignored by git). Each job is <id>.queue.json, holding the arguments for
  run-orders.ps1. The worker takes the oldest, renames it <id>.running.json, runs run-orders.ps1 with its output in
  <id>.out, then writes <id>.done.json (exit code, times, the output's last lines) and renames the job <id>.ran.json.
  Jobs run strictly in the order they were queued, and only one at a time (local-coder.ps1 also keeps a lock).

  - Exit 3 from run-orders.ps1 (no usable model): the worker records it and stops, leaving later jobs queued, so
    nothing runs on a model the owner hasn't set up. queue-orders.ps1 starts it again with the next job.
  - A job left as .running.json by a worker that died is never re-run blind (orders could be applied twice): it is
    marked done with exit 5, "interrupted", for the build to check that order's patch before queueing again.
  - With nothing queued for -IdleMinutes, the worker ends. queue-orders.ps1 starts a new one when it's needed.
  - Parking (owner, 2026-12-13): while nimbalyst-local/coder-queue/park.flag exists (park.ps1 sets it) the worker
    starts no job and ends; run-orders.ps1 stops before its next order and exits 8, having queued the orders it
    didn't run as job <id>-p. That is a clean stop: <id>.done.json names <id>-p as "continued", and a job queued
    -After <id> waits for <id>-p instead of being held. queue-orders.ps1 clears the flag when work is queued again.

  Nothing here writes or changes code: run-orders.ps1 and local-coder.ps1 do exactly what they do when run by hand.
  Its own log is nimbalyst-local/coder-queue/worker.log.

.EXAMPLE
  pwsh -NoProfile -File .claude/scripts/queue-orders.ps1 -Dir nimbalyst-local/work-orders/<version> -Item 13 -Wait
  (queue-orders.ps1 starts this worker; it isn't normally run by hand.)
#>
[CmdletBinding()]
param(
    [int] $IdleMinutes = 120
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
Set-Location -LiteralPath $repo

# A process started through WMI gets the environment Windows keeps for the user, which can lag behind the one a
# terminal has. Take PATH from the registry so git, opencode and pwsh are found the same way as in a terminal.
$machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$env:Path = (@($machinePath, $userPath) | Where-Object { $_ }) -join ';'

$queueDir = Join-Path $repo 'nimbalyst-local\coder-queue'
New-Item -ItemType Directory $queueDir -Force | Out-Null
$logPath = Join-Path $queueDir 'worker.log'
function Write-Log([string] $message) { Add-Content -LiteralPath $logPath "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $message" }

# One worker per repository.
$pidFile = Join-Path $queueDir 'worker.pid'
if (Test-Path -LiteralPath $pidFile) {
    $old = "$(Get-Content -LiteralPath $pidFile -Raw)".Trim()
    if ($old -match '^\d+$' -and [int]$old -ne $PID) {
        $proc = Get-Process -Id ([int]$old) -ErrorAction SilentlyContinue
        if ($proc -and $proc.ProcessName -match '^pwsh') { exit 0 }
    }
}
Set-Content -LiteralPath $pidFile $PID
Write-Log "worker started, pid $PID"

$runOrders = Join-Path $repo '.claude\scripts\run-orders.ps1'
$pwsh = (Get-Process -Id $PID).Path
$allowed = @('Dir', 'Item', 'Orders', 'Queue', 'Model', 'Variant', 'TimeoutMinutes')
$empty = Join-Path $queueDir 'empty.txt'
Set-Content -LiteralPath $empty '' -NoNewline

$parkFlag = Join-Path $queueDir 'park.flag'

function Write-Done([string] $id, [int] $code, [string] $started, [string] $note, [string] $continued) {
    $outPath = Join-Path $queueDir "$id.out"
    $tail = @(Get-Content -LiteralPath $outPath -Tail 20 -ErrorAction SilentlyContinue)
    [ordered]@{
        id = $id; exit = $code; started = $started; finished = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
        note = $note; continued = $continued; output = $tail
    } | ConvertTo-Json -Depth 3 | Set-Content -LiteralPath (Join-Path $queueDir "$id.done.json")
}

# A prerequisite's result, following parked jobs to the job that carries their rest: $null while not finished.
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

# The oldest queued job that may run now. A job queued with -After <id> runs only once that job has finished with
# exit 0: work queued ahead builds on the work before it, so it must never run on top of an item that stopped. If
# that job stopped, the dependent job stays queued (held) and later jobs that don't depend on it run instead.
$script:heldLogged = @{}
function Get-NextJob {
    foreach ($file in @(Get-ChildItem -LiteralPath $queueDir -Filter '*.queue.json' | Sort-Object Name)) {
        try { $job = Get-Content -LiteralPath $file.FullName -Raw | ConvertFrom-Json } catch { return $file }
        if (-not $job.after) { return $file }
        $done = Get-Outcome $job.after
        if (-not $done) { continue }   # its prerequisite (or the rest of a parked one) hasn't finished yet
        if ([int]$done.exit -eq 0) { return $file }
        if (-not $script:heldLogged.ContainsKey($file.Name)) {
            Write-Log "$($file.Name -replace '\.queue\.json$', '') held: $($job.after) finished with exit $($done.exit)"
            $script:heldLogged[$file.Name] = $true
        }
    }
    $null
}

# A job a dead worker left half done.
foreach ($stale in @(Get-ChildItem -LiteralPath $queueDir -Filter '*.running.json')) {
    $id = $stale.Name -replace '\.running\.json$', ''
    Write-Done $id 5 '' 'interrupted: the worker stopped while this job ran. Check the last order''s patch and the working tree before queueing it again.'
    Move-Item -LiteralPath $stale.FullName (Join-Path $queueDir "$id.ran.json") -Force
    Write-Log "$id marked interrupted"
}

$idleSince = Get-Date
try {
    while ($true) {
        if ("$(Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue)".Trim() -ne "$PID") { Write-Log 'another worker took over; stopping'; break }
        if (Test-Path -LiteralPath $parkFlag) { Write-Log 'parked (park.flag); stopping'; break }
        $next = Get-NextJob
        if (-not $next) {
            if (((Get-Date) - $idleSince).TotalMinutes -ge $IdleMinutes) { Write-Log "nothing queued for $IdleMinutes min; stopping"; break }
            Start-Sleep -Seconds 10
            continue
        }

        $id = $next.Name -replace '\.queue\.json$', ''
        $running = Join-Path $queueDir "$id.running.json"
        Move-Item -LiteralPath $next.FullName $running -Force
        $started = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
        try { $job = Get-Content -LiteralPath $running -Raw | ConvertFrom-Json } catch { $job = $null }
        $argList = @('-NoProfile', '-File', "`"$runOrders`"")
        $bad = $null
        if (-not $job -or -not $job.args) { $bad = 'the job file has no args' }
        else {
            foreach ($p in $job.args.PSObject.Properties) {
                if ($allowed -notcontains $p.Name) { $bad = "argument -$($p.Name) isn't allowed"; break }
                $value = "$($p.Value)"
                if ($value -match '"') { $bad = "argument -$($p.Name) holds a quote"; break }
                $argList += @("-$($p.Name)", "`"$value`"")
            }
        }
        if ($bad) {
            Write-Done $id 4 $started "not run: $bad"
            Move-Item -LiteralPath $running (Join-Path $queueDir "$id.ran.json") -Force
            Write-Log "$id refused: $bad"
            continue
        }

        Write-Log "$id started"
        $outPath = Join-Path $queueDir "$id.out"
        $env:CODER_JOB_ID = $id   # run-orders.ps1 names a parked job's rest after it
        $proc = Start-Process -FilePath $pwsh -NoNewWindow -PassThru -ArgumentList $argList -WorkingDirectory $repo `
            -RedirectStandardInput $empty -RedirectStandardOutput $outPath -RedirectStandardError "$outPath.err"
        $null = $proc.Handle
        $proc.WaitForExit()
        $code = $proc.ExitCode
        $errText = Get-Content -LiteralPath "$outPath.err" -Raw -ErrorAction SilentlyContinue
        if ($errText) { Add-Content -LiteralPath $outPath "`n--- stderr ---`n$errText" }
        Remove-Item -LiteralPath "$outPath.err" -ErrorAction SilentlyContinue
        $continued = if (Test-Path -LiteralPath (Join-Path $queueDir "$id-p.queue.json")) { "$id-p" } else { $null }
        $note = switch ($code) {
            0 { 'every order ran clean' } 1 { 'an item stopped' } 3 { 'no usable model: the worker stopped' } 4 { 'nothing to run' }
            8 { "parked: the orders not run are queued as $continued" }
            default { "run-orders.ps1 exit $code" }
        }
        if ($code -ne 8) { $continued = $null }
        Write-Done $id $code $started $note $continued
        # A stop must not sit unseen (owner, 2026-12-13): /continue and the build's wakeup session read this first.
        if ($code -eq 1 -or $code -eq 3) {
            @{ id = $id; exit = $code; at = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'); note = $note } |
                ConvertTo-Json | Set-Content -LiteralPath (Join-Path $queueDir 'stopped.flag')
        }
        Move-Item -LiteralPath $running (Join-Path $queueDir "$id.ran.json") -Force
        Write-Log "$id finished, exit $code"
        $idleSince = Get-Date
        if ($code -eq 3) { break }
    }
} finally {
    if ("$(Get-Content -LiteralPath $pidFile -Raw -ErrorAction SilentlyContinue)".Trim() -eq "$PID") {
        Remove-Item -LiteralPath $pidFile -ErrorAction SilentlyContinue
    }
    Write-Log "worker ended, pid $PID"
}
