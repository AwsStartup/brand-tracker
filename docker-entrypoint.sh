#!/bin/sh
set -eu
exec dotnet "$APP_DLL" "$@"
