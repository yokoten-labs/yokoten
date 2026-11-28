# 0064 A worker runs PowerShell only as plain words

Status: accepted
Date: 2026-11-28 (UTC)

## Context

Each worker rule reads the program a launcher runs: `env`, `sudo`, `wsl.exe`, `bash -c`,
`cmd /c` (record 0063). Issue #1393 checked the other launchers on a Windows host or on WSL.
`powershell -Command`, `pwsh -c`, `start` and `wsl.exe --exec=…` hid the program, so a worker
could unmark its worktree, push or post through them.

The guard reads a shell string with its bash reader. That works for `cmd /c` and `start`,
and for PowerShell that is only plain words. PowerShell has its own grammar: script blocks
(`& {…}`, `{…}.Invoke()`), variables (`$a='…'; iex $a`), and commands that run a string
(`Invoke-Expression`, `Invoke-Command`, `Start-Process`). `-EncodedCommand` (also `-e`, `-ec`,
`-enc`) takes the command as Base64 text. The bash reader can't see a program in any of them.

## Decision

1. **The guard reads these forms as it reads `bash -c`.** PowerShell's command is the words
   after `-Command` (also `-c:x`), or after its options. An option may be any start of its
   name, with `-` or `/`. `start` runs the words after its switches and an optional title.
   `wsl.exe --exec=x` runs `x`.
2. **For a worker, PowerShell passes only as plain words.** That is an allowlist of
   characters: letters, digits, space, and `_ - . / : , = @ + ' "`; a `\` path is refused too. Its words may not
   name a command that runs another: `iex`, `Invoke-Expression`, `icm`, `Invoke-Command`,
   `Start-Process`, `saps`, `start`, `Start-Job`, `sajb`. The command may not be encoded,
   and no option may be one the guard doesn't know. Anything else is refused as PowerShell
   the guard can't read. A command that passes is read again by the bash reader.
3. **The lead is not held to it.** The lead's rules read the same words; nothing is refused
   only for being PowerShell.

## Options not taken

- **Read PowerShell's grammar, or decode the Base64.** It is new grammar (architecture
  rule 6), and every gap in it is a way past the worker rules. An allowlist fails closed.
- **Refuse PowerShell for a worker entirely.** `powershell -c Get-ChildItem` and
  `pwsh -c "git status"` are common and safe.

## Consequences

- A worker writes PowerShell as plain words, or runs the program directly. `$HOME`, `;` and
  `|` in a PowerShell command are refused for a worker.
- `-File script.ps1` runs a file, as `bash script.sh` does. The guard does not read the file.
