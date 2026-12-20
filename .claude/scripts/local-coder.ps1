<#
.SYNOPSIS
  Runs one work order through the coder: OpenCode, headless, on whichever model OpenCode is set to use.

.DESCRIPTION
  All code is written by the coder (owner, 2026-11-03), and the coder is model-agnostic (owner, 2026-11-04):
  this script knows nothing about any model or server. Claude writes a work order (.claude/skills/local-coder/SKILL.md),
  and this runs it and reports what changed.
  - The model, in order: -Model, $env:CODER_MODEL, then the `model` set in OpenCode's own settings. It never
    falls back to OpenCode's built-in default, and never loads, switches or unloads a model. No model, a model OpenCode
    doesn't list, or one that can't be reached stops the run (exit 3), so the owner can choose.
  - Only the files listed under "## Files you may change" may change. Any other file the coder changed is put back
    exactly as it was before the run (exit 2), unless -KeepStray.
  - One order at a time: a second run while one is going stops at once.
  - Writes <order>.log (the coder's transcript) and <order>.result.md (what changed) beside the order.
  - A run that finishes with no REPORT block, having changed nothing outside the order, is asked for it once in the
    same OpenCode session (#150); the follow-up's output is appended to the transcript, and any file it changes is
    put back and counted as outside the order.

  - Protected files (.git/config, .git/description, every file under .git/hooks/, opencode.json, AGENTS.md, CLAUDE.md)
    are hashed before the run and checked after it, whatever OpenCode's own deny rules did (#134). Any change is put
    back from the copy taken before the run, the changed version is kept beside the order as
    <order>.protected/<path>, and the run fails with exit 6. Nobody else may edit these files while an order runs.

  Exit codes: 0 ran, changed only listed files; 1 the coder failed, timed out or another run is going; 2 it changed files
  outside the order (put back); 3 no usable model (ask the owner); 4 bad order; 6 a protected file changed (put back).
  -TestProtectedChange (tests only) appends a line to .git/description once the protected files are hashed, to prove
  the guard. -TestNoReport (tests only) hides the first run's REPORT line in the transcript, to prove the follow-up.

.EXAMPLE
  pwsh -NoProfile -File .claude/scripts/local-coder.ps1 -Order nimbalyst-local/work-orders/0.1.12/312-1.md
  pwsh -NoProfile -File .claude/scripts/local-coder.ps1 -Order <order> -Model provider/model -Variant high
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory)] [string] $Order,
    [string] $Model = $env:CODER_MODEL,
    [string] $Variant,
    [int] $TimeoutMinutes = 60,
    [switch] $KeepStray,
    [switch] $TestProtectedChange,
    [switch] $TestNoReport
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'coder-guards.ps1')   # transcript guards (#143), checked by coder-guards.test.ps1
$repo = (git rev-parse --show-toplevel).Trim()
Set-Location -LiteralPath $repo

function Stop-Order([int] $code, [string] $message) {
    Write-Output "LOCAL-CODER: $message"
    exit $code
}

# The order and the files it allows.
$orderPath = (Resolve-Path -LiteralPath $Order -ErrorAction SilentlyContinue)?.Path
if (-not $orderPath) { Stop-Order 4 "work order not found: $Order" }
$name = [IO.Path]::GetFileNameWithoutExtension($orderPath)
$allowed = @()
$inList = $false
foreach ($line in (Get-Content -LiteralPath $orderPath)) {
    if ($line -match '^##\s+Files you may change') { $inList = $true; continue }
    if ($inList -and $line -match '^##\s') { break }
    if ($inList -and $line -match '^\s*-\s+`([^`]+)`') { $allowed += ($Matches[1] -replace '\\', '/') }
}
if ($allowed.Count -eq 0) { Stop-Order 4 'the order has no "## Files you may change" list of `path` bullets' }

# The model: whatever OpenCode is set to use. Never OpenCode's built-in fallback.
$opencode = (Get-Command opencode -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1)?.Source
if (-not $opencode) { Stop-Order 3 'OpenCode is not installed (npm i -g opencode-ai).' }
$env:OPENCODE_DISABLE_CLAUDE_CODE = '1'   # AGENTS.md, not CLAUDE.md: the coder's context may be small
$env:OPENCODE_DISABLE_AUTOUPDATE = '1'
$env:NO_COLOR = '1'
# Retried: called seconds after the previous order's OpenCode exited, either call has come back empty
# (0.1.2, 2026-12-02: two runs stopped with exit 3 while the model was loaded and answering).
$listed = @()
$configModel = $null
for ($try = 1; $try -le 4; $try++) {
    if ($listed.Count -eq 0) {
        $listed = @(& $opencode models 2>$null | ForEach-Object { "$_".Trim() } | Where-Object { $_ -match '^\S+/\S+$' })
    }
    if (-not $Model -and -not $configModel) {
        try { $configModel = ((& $opencode debug config 2>$null | Out-String) | ConvertFrom-Json).model } catch { }
    }
    if ($listed.Count -gt 0 -and ($Model -or $configModel)) { break }
    Start-Sleep -Seconds 5
}
if (-not $Model) { $Model = $configModel }
if (-not $Model) {
    Stop-Order 3 ("no coding model chosen. Set `"model`" in OpenCode's settings, or pass -Model / CODER_MODEL. " +
        "OpenCode lists: $(if ($listed) { $listed -join ', ' } else { 'nothing' })")
}
if ($listed -notcontains $Model) {
    Stop-Order 3 "OpenCode doesn't list the model $Model. It lists: $(if ($listed) { $listed -join ', ' } else { 'nothing' })"
}

# One order at a time.
$lock = Join-Path $repo '.git\local-coder.lock'
if (Test-Path -LiteralPath $lock) {
    $other = Get-Content -LiteralPath $lock -ErrorAction SilentlyContinue
    if ($other -and (Get-Process -Id $other -ErrorAction SilentlyContinue)) { Stop-Order 1 "another work order is running (pid $other)." }
}
Set-Content -LiteralPath $lock $PID

# Paths OpenCode itself refuses the coder (the "deny" entries under permission.edit in opencode.json) can only be
# changed by someone else, such as the main session writing docs or notes while an order runs. They are left out of
# the stray check, so that work is never put back and the order isn't failed for it. OpenCode's "*" matches across
# folders, so it becomes ".*" here.
$coderDenied = @()
try {
    $oc = Get-Content -LiteralPath (Join-Path $repo 'opencode.json') -Raw | ConvertFrom-Json
    foreach ($rule in $oc.permission.edit.PSObject.Properties) {
        if ($rule.Value -eq 'deny') {
            $coderDenied += '^' + (([regex]::Escape($rule.Name) -replace '\\\*', '.*') -replace '\\\?', '.') + '$'
        }
    }
} catch { $coderDenied = @() }
function Test-CoderDenied([string] $path) {
    foreach ($re in $coderDenied) { if ($path -match $re) { return $true } }
    $false
}

function Get-DirtyFiles {
    git status --porcelain=v1 -uall --no-renames | ForEach-Object { $_.Substring(3).Trim('"') } |
        Where-Object { -not (Test-CoderDenied $_) }
}

# Protected files: checked by hash, independent of OpenCode's matching (#134). A path written in another case, or a
# command the deny rules miss, still can't leave one changed.
function Get-ProtectedFiles {
    $list = @('.git/config', '.git/description', 'opencode.json', 'AGENTS.md', 'CLAUDE.md')
    $hooks = Join-Path $repo '.git/hooks'
    if (Test-Path -LiteralPath $hooks) {
        $list += @(Get-ChildItem -LiteralPath $hooks -Recurse -File -Force -ErrorAction SilentlyContinue |
            ForEach-Object { $_.FullName.Substring($repo.Length).TrimStart('\', '/').Replace('\', '/') })
    }
    $list
}

$stash = Join-Path ([IO.Path]::GetTempPath()) "local-coder-$([guid]::NewGuid())"
$exitCode = 0
try {
    $protStash = Join-Path $stash '.protected'
    $protBefore = @{}
    foreach ($f in Get-ProtectedFiles) {
        $full = Join-Path $repo $f
        if (Test-Path -LiteralPath $full -PathType Leaf) {
            $protBefore[$f] = (Get-FileHash -LiteralPath $full).Hash
            $copy = Join-Path $protStash $f
            New-Item -ItemType Directory (Split-Path $copy) -Force | Out-Null
            Copy-Item -LiteralPath $full $copy -Force
        } else { $protBefore[$f] = 'missing' }
    }
    if ($TestProtectedChange) { Add-Content -LiteralPath (Join-Path $repo '.git/description') 'local-coder guard test' }

    # Remember every file that's already changed, so the coder's stray edits can be put back exactly.
    New-Item -ItemType Directory $stash -Force | Out-Null
    $before = @{}
    foreach ($f in Get-DirtyFiles) {
        if (Test-Path -LiteralPath $f -PathType Leaf) {
            $before[$f] = (Get-FileHash -LiteralPath $f).Hash
            $copy = Join-Path $stash $f
            New-Item -ItemType Directory (Split-Path $copy) -Force | Out-Null
            Copy-Item -LiteralPath $f $copy
        } else { $before[$f] = 'missing' }
    }

    $dir = Split-Path $orderPath
    $log = Join-Path $dir "$name.log"
    $message = "Carry out the attached work order ($name) exactly, following AGENTS.md. Every path in the order is " +
        "relative to the repository root ($repo), never to the order's own folder: never create or edit anything " +
        "under nimbalyst-local/. Finish with the REPORT block."
    $runArgs = @('run', "`"$message`"", '--model', $Model, '--dir', "`"$repo`"", '--title', "`"work order $name`"", '--file', "`"$orderPath`"")
    if ($Variant) { $runArgs += @('--variant', $Variant) }
    # OpenCode's own log shows provider errors that it otherwise retries silently.
    $ocLog = Join-Path $HOME '.local\share\opencode\log\opencode.log'
    $ocLogStart = if (Test-Path -LiteralPath $ocLog) { (Get-Item -LiteralPath $ocLog).Length } else { 0 }
    # nimbalyst-local/ is ignored by git, so Get-DirtyFiles can't see a file the coder writes there by mistake
    # (it once resolved an order's paths against the order's own folder). Remember what's there, outside the build
    # folders the scripts themselves write, and treat anything new as a stray write.
    $localRoot = Join-Path $repo 'nimbalyst-local'
    function Get-LocalFiles {
        if (-not (Test-Path -LiteralPath $localRoot)) { return @() }
        Get-ChildItem -LiteralPath $localRoot -Recurse -File -Force -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -notmatch '[\\/]nimbalyst-local[\\/](work-orders|backlog|tmp|usage|coder-queue|gate-tree|held)[\\/]' } |
            ForEach-Object { $_.FullName }
    }
    $localBefore = @(Get-LocalFiles)
    $started = Get-Date
    Write-Output "LOCAL-CODER: running $name on $Model$(if ($Variant) { " ($Variant)" })"
    # OpenCode (a Bun binary) has crashed at start-up before doing anything (0.1.2, 2026-12-02: "panic ...
    # Segmentation fault", "Bun has crashed", empty output, 13-66). Such a run gets one more start; any run that
    # wrote output or changed a file is never repeated.
    for ($attempt = 1; $attempt -le 2; $attempt++) {
    $p = Start-Process -FilePath $opencode -NoNewWindow -PassThru -ArgumentList $runArgs `
        -RedirectStandardOutput $log -RedirectStandardError "$log.err"
    $null = $p.Handle   # keeps ExitCode readable after the process ends

    $status = 'finished'
    $modelError = $null
    $deadline = $started.AddMinutes($TimeoutMinutes)
    while (-not $p.WaitForExit(5000)) {
        if ((Get-Date) -gt $deadline) { $status = "timed out after $TimeoutMinutes min"; break }
        if (Test-Path -LiteralPath $ocLog) {
            $fs = [IO.File]::Open($ocLog, 'Open', 'Read', 'ReadWrite')
            try {
                if ($fs.Length -gt $ocLogStart) {
                    $fs.Seek($ocLogStart, 'Begin') | Out-Null
                    $new = (New-Object IO.StreamReader($fs)).ReadToEnd()
                    $errors = @([regex]::Matches($new, 'message="stream error".*?error\.error="([^"]{0,200})'))
                    if ($errors.Count -ge 3) { $modelError = $errors[-1].Groups[1].Value; break }
                    # A model stuck repeating one tool call (0.1.2: one glob 934 times in 20 min) never ends on its
                    # own; stop it once the last 20 tool calls are all the same tool and pattern (#87).
                    $calls = @([regex]::Matches($new, 'message=evaluated permission=(\S+) pattern=(.*?) action\.') |
                        ForEach-Object { "$($_.Groups[1].Value) $($_.Groups[2].Value)" })
                    if ($calls.Count -ge 20 -and @($calls[-20..-1] | Sort-Object -Unique).Count -eq 1) {
                        $status = "stopped: the model repeated one tool call ($($calls[-1])) 20 times"; break
                    }
                }
            } finally { $fs.Dispose() }
        }
        # A model retrying an edit that has already landed never ends on its own either: stop it after 3 such
        # retries in a row, and the review judges the order by its patch (#143).
        if (Test-Path -LiteralPath $log) {
            $fs = [IO.File]::Open($log, 'Open', 'Read', 'ReadWrite')
            try { $out = (New-Object IO.StreamReader($fs, [Text.Encoding]::UTF8)).ReadToEnd() } finally { $fs.Dispose() }
            if ((Get-IdenticalEditRetries $out) -ge 3) {
                $status = 'stopped: edit already applied (the model retried it 3 times in a row; judge the order by its patch)'; break
            }
        }
    }
    if (-not $p.HasExited) { taskkill /PID $p.Id /T /F | Out-Null; $p.WaitForExit(10000) | Out-Null }
    if ($modelError) { $status = "stopped: the model can't be reached ($modelError)" }
    elseif ($status -eq 'finished' -and $p.ExitCode -ne 0) { $status = "failed (exit $($p.ExitCode))" }
    $errText = Get-Content -LiteralPath "$log.err" -Raw -ErrorAction SilentlyContinue
    $outText = Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue
    $crashedAtStart = $attempt -eq 1 -and -not $modelError -and $p.ExitCode -ne 0 -and
        "$errText" -match 'Bun has crashed|panic\(' -and -not "$outText".Trim() -and
        @(Get-LocalFiles).Count -eq $localBefore.Count -and
        -not @(Get-DirtyFiles | Where-Object { -not $before.ContainsKey($_) }).Count -and
        -not @($before.Keys | Where-Object {
            $h = if (Test-Path -LiteralPath $_ -PathType Leaf) { (Get-FileHash -LiteralPath $_).Hash } else { 'missing' }
            $h -ne $before[$_] }).Count
    if (-not $crashedAtStart) { break }
    Write-Output "LOCAL-CODER: OpenCode crashed at start-up before doing anything; starting it once more"
    Remove-Item -LiteralPath "$log.err" -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 5
    $ocLogStart = if (Test-Path -LiteralPath $ocLog) { (Get-Item -LiteralPath $ocLog).Length } else { 0 }
    }
    if ($errText) { Add-Content -LiteralPath $log "`n--- stderr ---`n$errText" }
    Remove-Item -LiteralPath "$log.err" -ErrorAction SilentlyContinue
    $logText = Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue
    if ($status -eq 'finished' -and $logText -match '(?m)^Error:') { $status = 'failed (the model or OpenCode reported an error)' }

    # A run can apply its edits exactly and end with no REPORT block (0.1.8: 3 of 9 orders). Ask for it once, in the
    # same OpenCode session, before the run is judged (#150). Only when the run finished and changed nothing outside
    # the order. Anything the follow-up changes is put back and counted as outside the order.
    $followUp = 'not needed'
    $followUpStray = @()
    if ($TestNoReport -and $logText) {
        $logText = $logText -replace '(?m)^REPORT([ \t]*\r?)$', 'REPORT-HIDDEN-BY-TEST$1'
        Set-Content -LiteralPath $log $logText -NoNewline
    }
    if ($status -eq 'finished' -and -not (Find-CoderReport $logText)) {
        $midStray = @(Get-DirtyFiles | Where-Object { $allowed -notcontains $_ -and (-not $before.ContainsKey($_) -or
            $(if (Test-Path -LiteralPath $_ -PathType Leaf) { (Get-FileHash -LiteralPath $_).Hash } else { 'missing' }) -ne $before[$_]) })
        $sid = $null
        if (Test-Path -LiteralPath $ocLog) {
            $fs = [IO.File]::Open($ocLog, 'Open', 'Read', 'ReadWrite')
            try {
                if ($fs.Length -gt $ocLogStart) {
                    $fs.Seek($ocLogStart, 'Begin') | Out-Null
                    $sid = Get-OrderSessionId ((New-Object IO.StreamReader($fs)).ReadToEnd()) "work order $name" $repo
                }
            } finally { $fs.Dispose() }
        }
        if ($midStray.Count -gt 0 -or @(Get-LocalFiles).Count -ne $localBefore.Count) {
            $followUp = 'not asked: the run changed files outside the order'
        } elseif (-not $sid) {
            $followUp = "not asked: this run's session wasn't found (exactly once) in OpenCode's log"
        } else {
            # What the follow-up may not change: every file as it is now.
            $midStash = Join-Path $stash '.followup'
            $mid = @{}
            foreach ($f in Get-DirtyFiles) {
                if (Test-Path -LiteralPath $f -PathType Leaf) {
                    $mid[$f] = (Get-FileHash -LiteralPath $f).Hash
                    $copy = Join-Path $midStash $f
                    New-Item -ItemType Directory (Split-Path $copy) -Force | Out-Null
                    Copy-Item -LiteralPath $f $copy
                } else { $mid[$f] = 'missing' }
            }
            $fuLog = "$log.followup"
            $fuArgs = @('run', '"Write the REPORT block from AGENTS.md for this order now. Change no file."',
                '--session', $sid, '--model', $Model, '--dir', "`"$repo`"")
            if ($Variant) { $fuArgs += @('--variant', $Variant) }
            Write-Output "LOCAL-CODER: no REPORT block; asking for it once (session $sid)"
            $q = Start-Process -FilePath $opencode -NoNewWindow -PassThru -ArgumentList $fuArgs `
                -RedirectStandardOutput $fuLog -RedirectStandardError "$fuLog.err"
            $null = $q.Handle
            if (-not $q.WaitForExit(10 * 60 * 1000)) { taskkill /PID $q.Id /T /F | Out-Null; $q.WaitForExit(10000) | Out-Null }
            $fuText = (@(Get-Content -LiteralPath $fuLog -Raw -ErrorAction SilentlyContinue) +
                @(Get-Content -LiteralPath "$fuLog.err" -Raw -ErrorAction SilentlyContinue)) -join "`n"
            Add-Content -LiteralPath $log "`n--- REPORT follow-up (session $sid, exit $($q.ExitCode)) ---`n$fuText"
            Remove-Item -LiteralPath $fuLog, "$fuLog.err" -Force -ErrorAction SilentlyContinue
            foreach ($f in (@($mid.Keys) + @(Get-DirtyFiles) | Sort-Object -Unique)) {
                $hash = if (Test-Path -LiteralPath $f -PathType Leaf) { (Get-FileHash -LiteralPath $f).Hash } else { 'missing' }
                $was = if ($mid.ContainsKey($f)) { $mid[$f] } else { $null }
                if ($hash -eq $was) { continue }
                $followUpStray += $f
                if ($was -eq 'missing') { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
                elseif ($was) { Copy-Item -LiteralPath (Join-Path $midStash $f) $f -Force }
                else {
                    git ls-files --error-unmatch -- $f *> $null
                    if ($LASTEXITCODE -eq 0) { git restore --source=HEAD --staged --worktree -- $f }
                    else { Remove-Item -LiteralPath $f -Force }
                }
            }
            $logText = Get-Content -LiteralPath $log -Raw -ErrorAction SilentlyContinue
            $followUp = "asked once: $(if (Find-CoderReport $logText) { 'REPORT written' } else { 'still no REPORT' })" +
                $(if ($followUpStray) { "; it changed $($followUpStray -join ', ') (put back)" } else { '' })
        }
    }
    $minutes = [math]::Round(((Get-Date) - $started).TotalMinutes, 1)

    # What changed in this run, and what was outside the order.
    $now = @(Get-DirtyFiles)
    $changed = @()
    foreach ($f in (@($before.Keys) + $now | Sort-Object -Unique)) {
        $hash = if (Test-Path -LiteralPath $f -PathType Leaf) { (Get-FileHash -LiteralPath $f).Hash } else { 'missing' }
        if ($before.ContainsKey($f)) { if ($hash -ne $before[$f]) { $changed += $f } }
        elseif ($now -contains $f) { $changed += $f }
    }
    $stray = @($changed | Where-Object { $allowed -notcontains $_ })
    $kept = @($changed | Where-Object { $allowed -contains $_ })
    if ($stray.Count -gt 0 -and -not $KeepStray) {
        foreach ($f in $stray) {
            if ($before.ContainsKey($f)) {
                if ($before[$f] -eq 'missing') { Remove-Item -LiteralPath $f -Force -ErrorAction SilentlyContinue }
                else { Copy-Item -LiteralPath (Join-Path $stash $f) $f -Force }
            } else {
                git ls-files --error-unmatch -- $f *> $null
                if ($LASTEXITCODE -eq 0) { git restore --source=HEAD --staged --worktree -- $f }
                else { Remove-Item -LiteralPath $f -Force }
            }
        }
    }

    $localStray = @(Get-LocalFiles | Where-Object { $localBefore -notcontains $_ } |
        ForEach-Object { $_.Substring($repo.Length).TrimStart('\', '/').Replace('\', '/') })
    foreach ($f in $localStray) { Remove-Item -LiteralPath (Join-Path $repo $f) -Force -ErrorAction SilentlyContinue }
    if ($localStray.Count -gt 0) { $stray = @($stray) + $localStray }
    if ($followUpStray.Count -gt 0) { $stray = @(@($stray) + $followUpStray | Sort-Object -Unique) }

    # Protected files: any change, new hook or deletion is put back; the changed version is kept for review (#134).
    $protChanged = @()
    foreach ($f in (@($protBefore.Keys) + @(Get-ProtectedFiles) | Sort-Object -Unique)) {
        $full = Join-Path $repo $f
        $hash = if (Test-Path -LiteralPath $full -PathType Leaf) { (Get-FileHash -LiteralPath $full).Hash } else { 'missing' }
        $was = if ($protBefore.ContainsKey($f)) { $protBefore[$f] } else { 'missing' }
        if ($hash -eq $was) { continue }
        $protChanged += $f
        if ($hash -ne 'missing') {
            $keep = Join-Path (Join-Path $dir "$name.protected") $f
            New-Item -ItemType Directory (Split-Path $keep) -Force | Out-Null
            Copy-Item -LiteralPath $full $keep -Force
        }
        if ($was -eq 'missing') { Remove-Item -LiteralPath $full -Force -ErrorAction SilentlyContinue }
        else { Copy-Item -LiteralPath (Join-Path $protStash $f) $full -Force }
    }

    # The REPORT block is the last line that is exactly "REPORT" (#150), never REPORT_HINT text in a printed diff.
    $report = Find-CoderReport $logText
    if (-not $report) { $report = 'none found: the coder did not finish with a REPORT block.' }
    $stat = if ($kept.Count -gt 0) { (git diff --stat -- $kept | Out-String).Trim() } else { '(no changes)' }
    $result = @(
        "# Result: $name"
        ''
        "- Model: $Model$(if ($Variant) { " ($Variant)" })"
        "- Run: $status, $minutes min"
        "- Changed (in the order): $(if ($kept) { $kept -join ', ' } else { 'nothing' })"
        "- Outside the order: $(if ($stray) { ($stray -join ', ') + $(if ($KeepStray) { ' (kept)' } else { ' (put back)' }) } else { 'nothing' })"
        "- REPORT follow-up: $followUp"
        "- Protected files changed: $(if ($protChanged) { ($protChanged -join ', ') + " (put back; changed copies in $name.protected/)" } else { 'none' })"
        "- Transcript: $log"
        ''
        '## Diff stat (tracked files)'
        ''
        '```'
        $stat
        '```'
        ''
        "## The coder's report"
        ''
        '```'
        $report
        '```'
    ) -join "`n"
    $resultPath = Join-Path $dir "$name.result.md"
    Set-Content -LiteralPath $resultPath $result
    Write-Output $result
    Write-Output "LOCAL-CODER: result written to $resultPath"

    if ($protChanged.Count -gt 0) { $exitCode = 6 }
    elseif ($modelError) { $exitCode = 3 }
    elseif ($status -ne 'finished') { $exitCode = 1 }
    elseif ($stray.Count -gt 0) { $exitCode = 2 }
} finally {
    Remove-Item -LiteralPath $stash -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $lock -Force -ErrorAction SilentlyContinue
}
exit $exitCode
