import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from toqta.service import ToqtaService  # noqa: E402


@pytest.fixture(scope="session")
def svc() -> ToqtaService:
    s = ToqtaService.load()
    return s


@pytest.fixture()
def fresh(svc: ToqtaService) -> ToqtaService:
    svc.reset()
    yield svc
    svc.reset()
