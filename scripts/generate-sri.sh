#!/usr/bin/env bash
# ============================================================
# Subresource Integrity (SRI) hash generator
# ============================================================
# Computes SHA-384 hashes for external CDN resources used by
# dashboard.html, so the browser can verify integrity before
# executing them.
#
# Usage: bash scripts/generate-sri.sh
# ============================================================

set -euo pipefail

# Resources to hash — add more lines as needed
declare -A RESOURCES=(
  ["chart.js@4.4.0"]="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"
)

echo "Computing SRI hashes (sha384)…"
echo

for name in "${!RESOURCES[@]}"; do
  url="${RESOURCES[$name]}"
  hash=$(curl -fsSL "$url" | openssl dgst -sha384 -binary | openssl base64 -A)
  echo "  $name"
  echo "    URL:       $url"
  echo "    integrity: sha384-$hash"
  echo
done

echo "Paste the integrity value into the <script> tag in dashboard.html:"
echo '  <script src="…" integrity="sha384-<hash>" crossorigin="anonymous"></script>'
