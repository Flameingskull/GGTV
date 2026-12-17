<#
  usage-check.ps1: the live Claude usage figure, and what each build job really cost in it (owner, 2026-12-13;
  measured costs, owner 2026-12-17).

  Refreshes LifeOS's usage cache (the owner's own SessionEnd hook, which calls Anthropic's usage endpoint itself) and
  prints the five-hour and seven-day figures. Exit 0: the five-hour figure is at or below -MaxPercent, so the job may
  start. Exit 4: it isn't: checkpoint state.md and stop. Exit 2: no figure (treat as 4).

  There is no fixed budget. The budget is what the live figure says is left in this window, and a job's cost is what
  that job measured last time, in five-hour percent (safe-build, "Budget rules"):
    -Job "<job description>" -Phase before|after -Build <version>
        also appends the reading to nimbalyst-local/usage/job-costs.csv. Take one before and one after every Claude
        job, with the job's own description ("Design #17: ...").
    -Costs
        prints what each kind of job measured (before/after pairs from that file, newest builds first): the numbers
        to plan with. The window is shared with every other session on the account, so a pair includes whatever ran
        beside it: plan with the higher figures, never the lowest.
#>
param(
    [int]$MaxPercent = 80,  # default cap raised from 70 by the owner, 2026-12-15
    [string]$Job = '',
    [ValidateSet('', 'before', 'after')][string]$Phase = '',
    [string]$Build = '',
    [switch]$Costs,
    [int]$Last = 30
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$log  = Join-Path $root 'nimbalyst-local/usage/job-costs.csv'

if ($Costs) {
    if (-not (Test-Path -LiteralPath $log)) { Write-Output 'COSTS: nothing measured yet. Measure the first job of each kind before planning more.'; exit 0 }
    $rows = @(Import-Csv -LiteralPath $log)
    $pairs = foreach ($g in ($rows | Group-Object { "$($_.build)|$($_.job)" })) {
        $b = $g.Group | Where-Object phase -eq 'before' | Select-Object -Last 1
        $a = $g.Group | Where-Object phase -eq 'after'  | Select-Object -Last 1
        if ($b -and $a -and ([datetime]$a.time -gt [datetime]$b.time)) {
            $d = [double]$a.five - [double]$b.five
            # A reset between the two readings makes the difference meaningless.
            if ($d -ge 0) { [pscustomobject]@{ time = $a.time; build = $b.build; kind = ($b.job -split '[:(#]')[0].Trim(); job = $b.job; cost = $d } }
        }
    }
    if (-not $pairs) { Write-Output 'COSTS: no complete before/after pairs yet.'; exit 0 }
    Write-Output 'COSTS (five-hour %, measured; plan with the high figure):'
    foreach ($k in ($pairs | Group-Object kind | Sort-Object Name)) {
        $c = $k.Group | ForEach-Object cost | Sort-Object
        Write-Output ("  {0}: {1} measured, low {2}, high {3}" -f $k.Name, $c.Count, $c[0], $c[-1])
    }
    Write-Output 'Latest:'
    $pairs | Sort-Object time | Select-Object -Last $Last | ForEach-Object { Write-Output ("  {0} {1}: {2}" -f $_.build, $_.job, $_.cost) }
    exit 0
}

$hook  = Join-Path $HOME '.claude/hooks/UpdateCounts.hook.ts'
$cache = Join-Path $HOME '.claude/LIFEOS/MEMORY/STATE/usage-cache.json'
if (Test-Path -LiteralPath $hook) { & bun $hook 2>$null | Out-Null }
if (-not (Test-Path -LiteralPath $cache)) { Write-Output 'USAGE: no usage cache found'; exit 2 }
$age = (Get-Date) - (Get-Item -LiteralPath $cache).LastWriteTime
$u = Get-Content -LiteralPath $cache -Raw | ConvertFrom-Json
$five = $u.five_hour.utilization; $week = $u.seven_day.utilization
if ($null -eq $five) { Write-Output 'USAGE: the cache holds no five-hour figure'; exit 2 }
$reset = ([datetime]$u.five_hour.resets_at).ToUniversalTime().ToString('ddd dd MMM HH:mm') + ' UTC'
$stale = if ($age.TotalMinutes -gt 10) { " (STALE: cache $([int]$age.TotalMinutes) min old, refresh failed)" } else { '' }
Write-Output "USAGE: five-hour $five% (resets $reset), seven-day $week%, limit for this job $MaxPercent%$stale"
if ($Job -and $Phase -and -not $stale) {
    $dir = Split-Path -Parent $log
    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
    [pscustomobject]@{ time = (Get-Date).ToUniversalTime().ToString('s'); build = $Build; job = $Job; phase = $Phase; five = $five; week = $week; reset = $reset } |
        Export-Csv -LiteralPath $log -Append -NoTypeInformation
}
if ($Phase -eq 'after') { exit 0 }  # an after-reading never blocks; the next job's own check does
if ($stale -or $five -gt $MaxPercent) { exit 4 }
exit 0
