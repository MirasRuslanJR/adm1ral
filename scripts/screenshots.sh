#!/usr/bin/env bash
# Скриншоты интерфейса для README и презентации.
# Требует запущенный сервер (scripts/start.sh) и Microsoft Edge или Chrome.
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=docs/screenshots
mkdir -p "$OUT"
BASE=${BASE:-http://127.0.0.1:8000}
BROWSER=${BROWSER:-"/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"}

shot() { # имя ширина высота путь
  "$BROWSER" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$2,$3" --virtual-time-budget=6000 --screenshot="$PWD/$OUT/$1.png" "$BASE/$4" >/dev/null 2>&1
  echo "$OUT/$1.png"
}

curl -s -X POST "$BASE/api/reset" >/dev/null
shot 01_allow 1440 1000 "?scenario=mom&run=1&static=1&theme=light"
shot 02_warn 1440 1000 "?scenario=rent&run=1&static=1&theme=light"
shot 03_hold 1440 1000 "?scenario=relative&run=1&static=1&theme=light"
shot 04_block 1440 1000 "?scenario=safe_account&run=1&static=1&theme=light"
shot 05_takeover 1440 1000 "?scenario=takeover&run=1&static=1&theme=light"
shot 06_network_before 1440 1000 "?scenario=network&run=1&static=1&theme=light"

# Аналитик подтверждает мошенничество по последнему решению «безопасный счёт».
ID=$(curl -s "$BASE/api/decisions" | python -c "import json,sys; print(next(d['id'] for d in json.load(sys.stdin) if d['scenario_id']=='safe_account'))")
curl -s -X POST "$BASE/api/decisions/$ID/feedback" -H "Content-Type: application/json" -d '{"label":"fraud"}' >/dev/null
shot 07_network_after 1440 1000 "?scenario=network&run=1&static=1&theme=light"
shot 08_graph 1440 1000 "?tab=graph&static=1&theme=light"
shot 09_model 1440 1400 "?tab=model&static=1&theme=light"
shot 10_journal 1440 1000 "?tab=journal&static=1&theme=light"
shot 11_block_dark 1440 1000 "?scenario=safe_account&run=1&static=1&theme=dark"
shot 12_mobile 400 860 "?scenario=safe_account&run=1&static=1&theme=light"
curl -s -X POST "$BASE/api/reset" >/dev/null
