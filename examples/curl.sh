#!/usr/bin/env bash
# Raw REST calls against the public Noteboxd API.
# Usage: NOTEBOXD_API_KEY=nb_live_... ./curl.sh
set -euo pipefail

: "${NOTEBOXD_API_KEY:?Set NOTEBOXD_API_KEY (get one at https://developers.noteboxd.com)}"
BASE="${NOTEBOXD_API_BASE_URL:-https://api.noteboxd.com}"
AUTH=(-H "Authorization: Bearer ${NOTEBOXD_API_KEY}")

echo "# Universal search for 'oud'"
curl --fail-with-body -sS "${AUTH[@]}" "${BASE}/v2/search?q=oud&limit=5"
echo

echo "# Woody fragrances (filtered browse, cursor paginated)"
curl --fail-with-body -sS "${AUTH[@]}" "${BASE}/v2/fragrances?note=oud&limit=5"
echo

echo "# A note profile"
curl --fail-with-body -sS "${AUTH[@]}" "${BASE}/v2/notes/oud"
echo

# Trending is paid-only; opt in rather than unexpectedly consuming paid allowance.
if [[ "${NOTEBOXD_RUN_PAID_EXAMPLES:-0}" == "1" ]]; then
  echo "# Trending fragrance and note snapshot ($0.030/call)"
  curl --fail-with-body -sS "${AUTH[@]}" "${BASE}/v2/trending?fragrances=5&notes=5"
  echo
fi
