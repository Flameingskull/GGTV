# Checks the transcript guards in coder-guards.ps1. Run: pwsh -NoProfile -File .claude/scripts/coder-guards.test.ps1
# [-Replay <a coder transcript>]. Exit 0 when every check passes.
param([string]$Replay)
. (Join-Path $PSScriptRoot 'coder-guards.ps1')

$e = [char]27; $arrow = [char]0x2190
$err = "$e[91m$e[1mError: $e[0mNo changes to apply: oldString and newString are identical."
$applied = "$e[0m$arrow $e[0mEdit server/src/a.ts"
$failed = "$e[0m$([char]0x2717) $e[0mEdit server/src/a.ts failed"
$read = "$e[0m$([char]0x2192) $e[0mRead server/src/a.ts"
$fails = 0
function Check([string]$what, $got, $want) {
    if ($got -eq $want) { Write-Output "ok   $what" } else { Write-Output "FAIL $what (got $got, want $want)"; $script:fails++ }
}

Check 'empty transcript' (Get-IdenticalEditRetries '') 0
Check 'one retry then a REPORT' (Get-IdenticalEditRetries (@($failed, $err, $applied, 'REPORT', 'Status: done') -join "`n")) 0
Check 'one retry at the end' (Get-IdenticalEditRetries (@($read, $failed, $err) -join "`n")) 1
Check 'three in a row, reads between' (Get-IdenticalEditRetries (@($read, $failed, $err, $failed, $err, $read, $failed, $err) -join "`n")) 3
Check 'an applied edit resets the count' (Get-IdenticalEditRetries (@($failed, $err, $failed, $err, $applied, $failed, $err) -join "`n")) 1
Check 'the words quoted in prose do not count' (Get-IdenticalEditRetries 'The edit failed with "No changes to apply: oldString and newString are identical"') 0

if ($Replay) {
    $text = Get-Content -LiteralPath $Replay -Raw -Encoding utf8
    # The guard checks the transcript every few seconds; find the first point where it would stop the run.
    $lines = $text -split "`n"; $at = 0
    for ($i = 0; $i -lt $lines.Count; $i++) {
        if ($lines[$i] -match 'No changes to apply') {
            if ((Get-IdenticalEditRetries (($lines[0..$i]) -join "`n")) -ge 3) { $at = $i + 1; break }
        }
    }
    if ($at) { Write-Output "replay: the guard stops $Replay at line $at of $($lines.Count)" }
    else { Write-Output "replay: the guard never stops $Replay" }
}
if ($fails) { Write-Output "$fails check(s) failed"; exit 1 }
Write-Output 'all checks passed'
