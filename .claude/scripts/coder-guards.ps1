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

# Report lookup (#150). AGENTS.md starts the REPORT block with a line that is exactly "REPORT". Looking for the word
# anywhere (LastIndexOf) took REPORT_HINT in a printed diff as the report. Returns the transcript from the last such
# line, without colour codes, or $null when there is none.
function Find-CoderReport {
    param([string]$Text)
    if (-not $Text) { return $null }
    $plain = $Text -replace "$([char]27)\[[0-9;]*m", ''
    $hits = [regex]::Matches($plain, '(?m)^REPORT[ \t]*\r?$')
    if ($hits.Count -eq 0) { return $null }
    $plain.Substring($hits[$hits.Count - 1].Index).Trim()
}

# The OpenCode session a work order's run created (#150), found in the part of OpenCode's log written since the run
# began. OpenCode logs it as: message=created id=ses_... directory="D:\\User Gits\\GGTV\\GGTV" ... title="work order X".
# Matched by folder and title, because another project's coder writes to the same log. $null unless exactly one.
function Get-OrderSessionId {
    param([string]$LogText, [string]$Title, [string]$Directory)
    if (-not $LogText -or -not $Title -or -not $Directory) { return $null }
    $dir = [regex]::Escape((($Directory -replace '/', '\').TrimEnd('\')).Replace('\', '\\'))
    $pattern = "message=created id=(ses_[A-Za-z0-9]+) [^\r\n]*?directory=""$dir"" [^\r\n]*?title=""$([regex]::Escape($Title))"""
    $ids = @([regex]::Matches($LogText, $pattern, 'IgnoreCase') | ForEach-Object { $_.Groups[1].Value } | Sort-Object -Unique)
    if ($ids.Count -eq 1) { return $ids[0] }
    $null
}
