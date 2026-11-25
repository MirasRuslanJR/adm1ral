from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = BACKEND_ROOT / "artifacts"
FRONTEND_DIST = BACKEND_ROOT.parent / "frontend" / "dist"

# Единый seed: мир, датасет и модель воспроизводятся побитово.
SEED = 20261126

# Пороги лестницы реакций (настраиваются банком).
THRESHOLDS = {"warn": 0.30, "hold": 0.60, "block": 0.85}

# Время охлаждения на ступени «Пауза», минут.
COOLING_OFF_MIN = 30

# Размер синтетического мира.
N_PERSONAL = 16000
N_CLIENTS = 5000
N_TRANSACTIONS = 60000
FRAUD_SHARE = 0.04
