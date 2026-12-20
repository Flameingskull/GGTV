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

# Report lookup (#150).
$hintDiff = @($read, '+  lines.push(REPORT_HINT);', '-import { REPORT_HINT } from ''./errors.js'';', $read) -join "`n"
Check 'no report: empty transcript' ($null -eq (Find-CoderReport '')) $true
Check 'no report: REPORT_HINT in a diff is not the report' ($null -eq (Find-CoderReport $hintDiff)) $true
Check 'no report: "no REPORT block" in prose' ($null -eq (Find-CoderReport 'the run ended with no REPORT block')) $true
$withReport = (@($applied, 'REPORT', 'Status: done', '- Changed: server/src/a.ts') -join "`r`n")
Check 'report: starts at its own line' (Find-CoderReport $withReport) ((@('REPORT', 'Status: done', '- Changed: server/src/a.ts') -join "`r`n"))
Check 'report: then a diff with REPORT_HINT after it' ((Find-CoderReport ($withReport + "`n" + $hintDiff)).StartsWith('REPORT')) $true
Check 'report: in colour' (Find-CoderReport "$e[0mREPORT$e[0m`nStatus: done") ("REPORT`nStatus: done")
Check 'report: the follow-up''s REPORT wins' (Find-CoderReport (@('REPORT', 'Status: partial', '--- REPORT follow-up ---', 'REPORT', 'Status: done') -join "`n")) ("REPORT`nStatus: done")

# Session lookup (#150).
$mk = { param($id, $dir, $title) "timestamp=2026-12-20T02:50:35.564Z level=INFO run=b806f7b2 message=created id=$id slug=nimble-orchid version=1.19.5 projectID=16cb directory=""$dir"" path="""" workspaceID=undefined parentID=undefined title=""$title"" agent=undefined" }
$ours = & $mk 'ses_d6ea44d53ffe1A8vvHGZ2qNNdj' 'D:\\User Gits\\GGTV\\GGTV' 'work order 148-3'
$other = & $mk 'ses_e5c1a7aa9ffew0l2LtSTHFXrwq' 'D:\\User Gits\\FitLens' 'work order 148-3'
Check 'session: found by folder and title' (Get-OrderSessionId (@($other, $ours) -join "`n") 'work order 148-3' 'D:/User Gits/GGTV/GGTV') 'ses_d6ea44d53ffe1A8vvHGZ2qNNdj'
Check 'session: another project''s order of the same name is not ours' ($null -eq (Get-OrderSessionId $other 'work order 148-3' 'D:/User Gits/GGTV/GGTV')) $true
Check 'session: another order in our folder is not ours' ($null -eq (Get-OrderSessionId $ours 'work order 148-30' 'D:/User Gits/GGTV/GGTV')) $true
Check 'session: two sessions for one run means none' ($null -eq (Get-OrderSessionId (@($ours, ($ours -replace 'ses_d6ea', 'ses_aaaa')) -join "`n") 'work order 148-3' 'D:/User Gits/GGTV/GGTV')) $true
Check 'session: nothing logged' ($null -eq (Get-OrderSessionId '' 'work order 148-3' 'D:/User Gits/GGTV/GGTV')) $true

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
