#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> 1/2 Hämtar eventuella nya 2026-dokument från riksbank.se..."
python3 scripts/fetch_riksbank.py --refresh-shared

echo ""
echo "==> 2/2 Extraherar PDF-text, tolkar Excel-sifferunderlag och bygger webbdata..."
python3 scripts/build_data.py

echo ""
echo "Uppdateringen är klar!"
