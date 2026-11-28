Fixed

Each worker rule now reads the command behind `powershell -Command`, `pwsh -c`, cmd's `start` and `wsl.exe --exec=…`, so a worker can't unmark, push or post through them. A worker's PowerShell command passes only as plain words: a script block, a variable, `Invoke-Expression` or an encoded command is refused, because the guard can't read it (record 0064, #1393).
