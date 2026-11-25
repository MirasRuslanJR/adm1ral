# Запуск демо Toqta на Windows: powershell -ExecutionPolicy Bypass -File scripts\start.ps1
# Ставит зависимости при первом запуске, собирает интерфейс, обучает модель (около 10 секунд)
# и запускает один сервер: API и интерфейс на http://127.0.0.1:8000
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $root

python -c "import sklearn, fastapi, networkx" 2>$null
if ($LASTEXITCODE -ne 0) { python -m pip install -r backend\requirements.txt }

if (-not (Test-Path "frontend\node_modules")) { npm --prefix frontend install }
if (-not (Test-Path "frontend\dist\index.html")) { npm --prefix frontend run build }

if (-not (Test-Path "backend\artifacts\model.pkl")) {
  Push-Location backend
  $env:PYTHONIOENCODING = "utf-8"
  python -m toqta.train
  Pop-Location
}

Write-Output "Toqta: откройте http://127.0.0.1:8000 (документация API: http://127.0.0.1:8000/docs)"
python -m uvicorn toqta.api:app --app-dir backend --host 127.0.0.1 --port 8000
