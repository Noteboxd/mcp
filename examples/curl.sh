#!/usr/bin/env bash
# Raw REST calls against the public Noteboxd API.
# Usage: NOTEBOXD_API_KEY=nb_live_... ./curl.sh
set -euo pipefail

: "${NOTEBOXD_API_KEY:?Set NOTEBOXD_API_KEY (get one at https://developers.noteboxd.com)}"
BASE="${NOTEBOXD_API_BASE_URL:-https://api.noteboxd.com}"
AUTH=(-H "Authorization: Bearer ${NOTEBOXD_API_KEY}")

echo "# Universal search for 'oud'"
curl -s "${AUTH[@]}" "${BASE}/v1/search?q=oud&limit=5"
echo

echo "# Woody fragrances (filtered browse, cursor paginated)"
curl -s "${AUTH[@]}" "${BASE}/v1/fragrances?note=oud&limit=5"
echo

echo "# A note profile"
curl -s "${AUTH[@]}" "${BASE}/v1/notes/oud"
echo

echo "# Trending right now"
curl -s "${AUTH[@]}" "${BASE}/v1/trending?limit=5"
echo
