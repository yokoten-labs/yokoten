Fixed

Each worker rule now reads the command behind cmd's `start` and `wsl.exe --exec=…`, so a worker can't unmark, push or post through them. A worker does not start PowerShell (`powershell`, `pwsh`) in any form: its grammar hides what it runs. The lead may still run it (record 0064, #1393).
