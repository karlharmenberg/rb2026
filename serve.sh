#!/usr/bin/env bash
set -euo pipefail

PORT="${1:-8026}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Startar lokal webbserver för Riksbankens penningpolitik 2026..."
echo "Öppna: http://localhost:${PORT}/"
echo "Tryck Ctrl+C för att avsluta."
cd "$ROOT_DIR"
exec python3 -m http.server "$PORT" --bind 127.0.0.1
