# 0064 A worker does not start PowerShell

Status: accepted
Date: 2026-11-28 (UTC)

## Context

Each worker rule reads the program a launcher runs: `env`, `sudo`, `wsl.exe`, `bash -c`,
`cmd /c` (record 0063). Issue #1393 checked the other launchers on a Windows host or on WSL.
`powershell -Command`, `pwsh -c`, `start` and `wsl.exe --exec=…` hid the program, so a worker
could unmark its worktree, push or post through them.

The guard reads a shell string with its bash reader. That works for `cmd /c` and `start`. It
does not work for PowerShell, which has its own grammar. Three reviews of issue #1393 each
found a new way to hide a program from the bash reader:

1. `-EncodedCommand` (also `-e`, `-ec`, `-enc`) takes the command as Base64 text.
2. Script blocks and commands that run a string: `& {…}`, `{…}.Invoke()`, `iex '…'`,
   `$a='…'; iex $a`, `Invoke-Command`, `Start-Process`.
3. An alias on a new line: `sal g git` then `g push`. More commands can run a file, a module
   or a web request: `ii`, `Import-Module`, `Add-Type`, `Invoke-WebRequest -Method Post`.

An allowlist of plain characters and a list of runner commands closed each one in turn, and
the next review found the next gap.

## Decision

1. **A worker does not start PowerShell.** The guard refuses `powershell`, `powershell_ise`,
   `pwsh` and `pwsh-preview` (with or without `.exe`) for a worker in any form: `-Command`, free words,
   `-File`, standard input, `-EncodedCommand`. It also refuses them behind `cmd /c`, `start`,
   `wsl.exe` or `env`. The refusal says to use bash, or to ask the lead.
2. **The guard still reads cmd's `start` and `wsl.exe --exec=x`.** `start` runs the words after
   its switches and an optional title. `wsl.exe --exec=x` runs `x`.
3. **The lead is not affected.** For the lead's rules, the guard still reads PowerShell's
   command: the words after `-Command` (also `-c:x`), or after its options.

## Options not taken

- **An allowlist of plain PowerShell.** It was tried. Each fix left the next gap open,
  because the allowlist had to know PowerShell's grammar.
- **Read PowerShell's grammar, or decode the Base64.** It is new grammar (architecture
  rule 6), and every gap in it is a way past the worker rules.

## Consequences

- A worker that needs PowerShell, even a harmless `Get-ChildItem`, asks the lead. Most work
  runs in bash, so the cost is small.
- A worker on Windows runs git, gh and node from bash, where the guard reads them.
- The refusal finds PowerShell where the guard finds a program. These still pass:
  - a wrapper the guard does not know, such as `tmux new pwsh` or `gdb --args pwsh` (issue 1397);
  - a copy or link under another name;
  - a call from an interpreter, such as `python -c "os.system('pwsh')"`.
  The last two hide `git push` the same way, so they are not new.
