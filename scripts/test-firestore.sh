#!/usr/bin/env bash
set -euo pipefail
jar="${FIRESTORE_JAR:-${TMPDIR:-/tmp}/mcphub-firestore-1.19.8.jar}"
if [[ ! -f "$jar" ]]; then
  curl --retry 3 -fsSL https://storage.googleapis.com/firebase-preview-drop/emulator/cloud-firestore-emulator-v1.19.8.jar -o "$jar"
fi
echo "9d43599ed6151199e8d604dc87fac51218e49e5f3a48519b1ae560bbe5e3382d  $jar" | sha256sum -c -
java -jar "$jar" --host 127.0.0.1 --port 8491 --project_id demo-mcphub --rules firestore.rules &
emulator=$!
trap 'kill "$emulator" 2>/dev/null || true' EXIT
for attempt in {1..30}; do
  kill -0 "$emulator"
  if curl -s http://127.0.0.1:8491/ >/dev/null; then
    node --import tsx scripts/check-firestore.ts
    exit 0
  fi
  sleep 1
done
exit 1
