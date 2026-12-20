# Guards that local-coder.ps1 runs on a coder run's transcript while it runs. Dot-sourced; defines functions only.

# Edit-retry guard (#143). After an order's edit has landed, the model can keep retrying the same edit, and OpenCode
# answers each retry "Error: No changes to apply: oldString and newString are identical." (0.1.5: order 17-11 retried
# 548 times in 13.8 min). Each retry re-reads the file first, so #87's repeated-call guard never sees one call repeat.
# Returns how many such failures came in a row at the end of the transcript; an edit that applied resets the count.
function Get-IdenticalEditRetries {
    param([string]$Text)
    if (-not $Text) { return 0 }
    $plain = $Text -replace "$([char]27)\[[0-9;]*m", ''
    $applied = "$([char]0x2190) Edit "   # OpenCode prints an applied edit as "<- Edit <file>" with a left arrow
    $count = 0
    foreach ($m in [regex]::Matches($plain, "(?m)^(?:$([regex]::Escape($applied))|Error: No changes to apply: oldString and newString are identical)")) {
        if ($m.Value -eq $applied) { $count = 0 } else { $count++ }
    }
    $count
}
