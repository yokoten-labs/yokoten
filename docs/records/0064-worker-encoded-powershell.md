# 0064 A worker may not run an encoded PowerShell command

Status: accepted
Date: 2026-11-28 (UTC)

## Context

Each worker rule reads the program a launcher runs: `env`, `sudo`, `wsl.exe`, `bash -c`,
`cmd /c` (record 0063). Issue #1393 checked the other launchers on a Windows host or on WSL.
`powershell -Command`, `pwsh -c`, `start` and `wsl.exe --exec=…` hid the program, so a worker
could unmark its worktree, push or post through them.

Most of these forms carry the command as plain text, and the guard now reads it. One form
does not. `-EncodedCommand` (also `-e`, `-ec`, `-enc`) takes the command as Base64 of UTF-16
text. The guard sees only letters, not a program.

## Decision

1. **The guard reads these forms as it reads `bash -c`.** PowerShell's command is the words
   after `-Command`, or after its options. An option may be any start of its name, with `-`
   or `/`. `start` runs the words after its title and switches. `wsl.exe --exec=x` runs `x`.
2. **A worker may not run `powershell` or `pwsh` with `-EncodedCommand`.** The refusal says
   to run the command as plain text. The lead may still run one.

## Options not taken

- **Decode the Base64 and read the text.** It is new grammar for one form (architecture
  rule 6). A plain command does the same work, and the guard reads it already.
- **Let it pass.** Then the encoded form is the way past every worker rule.

## Consequences

- A worker that needs PowerShell writes the command in plain text.
- `-File script.ps1` runs a file, as `bash script.sh` does. The guard does not read the file.
