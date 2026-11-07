#!/usr/bin/env bash
set -euo pipefail
task_sdk="$HOME/.local/share/brandtracker/dotnet/dotnet"
if [[ -x "$task_sdk" ]]; then exec "$task_sdk" "$@"; fi
exec dotnet "$@"
