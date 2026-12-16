<#
  usage-check.ps1: the live Claude usage figure, read before every Claude job in a build (owner, 2026-12-13).

  Refreshes LifeOS's usage cache (the owner's own SessionEnd hook, which calls Anthropic's usage endpoint itself) and
  prints the five-hour and seven-day figures. Exit 0: the five-hour figure is at or below -MaxPercent, so the job may
  start. Exit 4: it isn't: checkpoint state.md and stop until the reset time printed. Exit 2: no figure (treat as 4).

  -MaxPercent is 100 minus the job's expected cost minus the reserve (safe-build, "Budget rules"). Typical costs from
  0.1.2 (five-hour %, Opus): a gate auditor 10-15, a Design or Fix job writing many orders 10-20, a Review 3-6.
#>
param([int]$MaxPercent = 80)  # default cap raised from 70 by the owner, 2026-12-15
$ErrorActionPreference = 'Stop'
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
if ($stale -or $five -gt $MaxPercent) { exit 4 }
exit 0
