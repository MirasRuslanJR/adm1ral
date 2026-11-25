#!/usr/bin/env bash
# Запуск демо Toqta (macOS, Linux, Git Bash): bash scripts/start.sh
# Ставит зависимости при первом запуске, собирает интерфейс, обучает модель (около 10 секунд)
# и запускает один сервер: API и интерфейс на http://127.0.0.1:8000
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PYTHON:-python}

$PY -c "import sklearn, fastapi, networkx" 2>/dev/null || $PY -m pip install -r backend/requirements.txt
[ -d frontend/node_modules ] || npm --prefix frontend install
[ -f frontend/dist/index.html ] || npm --prefix frontend run build
if [ ! -f backend/artifacts/model.pkl ]; then
  (cd backend && PYTHONIOENCODING=utf-8 $PY -m toqta.train)
fi

echo "Toqta: откройте http://127.0.0.1:8000 (документация API: http://127.0.0.1:8000/docs)"
exec $PY -m uvicorn toqta.api:app --app-dir backend --host 127.0.0.1 --port 8000
