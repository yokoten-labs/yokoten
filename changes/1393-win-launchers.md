Fixed

Each worker rule now reads the command behind `powershell -Command`, `pwsh -c`, cmd's `start` and `wsl.exe --exec=…`, so a worker can't unmark, push or post through them. A worker may not run an encoded PowerShell command, which the guard can't read (record 0064, #1393).
