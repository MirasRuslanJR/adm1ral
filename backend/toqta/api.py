"""REST API Toqta. Документация после запуска: http://localhost:8000/docs"""

from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import __version__, config
from .service import NotFound, ToqtaService

state: dict[str, ToqtaService] = {}


def service() -> ToqtaService:
    if "svc" not in state:
        state["svc"] = ToqtaService.load()
    return state["svc"]


@asynccontextmanager
async def lifespan(_app: FastAPI):
    service()
    yield


app = FastAPI(
    title="Toqta API",
    version=__version__,
    description="Оценка риска перевода: контекст манипуляции, сеть получателя, личная норма клиента. Только синтетические данные.",
    lifespan=lifespan,
)


class SessionContext(BaseModel):
    """Сигналы сессии. В реальности их передаёт SDK мобильного приложения, в демо они задаются вручную."""

    call_active: bool = False
    call_unknown_number: bool = False
    call_duration_min: float = Field(0, ge=0, le=600)
    session_started_during_call: bool = False
    remote_access_app: bool = False
    new_device: bool = False
    credentials_changed_24h: bool = False
    paste_recipient: bool = False
    confirm_hesitation_sec: float = Field(4, ge=0, le=3600)
    session_duration_sec: float = Field(70, ge=1, le=86400)
    name_mismatch: bool = False


class AssessRequest(BaseModel):
    client_id: str
    recipient_id: str
    amount: float = Field(gt=0, le=1_000_000_000)
    hour: int = Field(ge=0, le=23)
    context: SessionContext = SessionContext()
    scenario_id: str | None = None
    dry_run: bool = Field(False, description="Контрфактическая проверка без записи в журнал")


class AnswersRequest(BaseModel):
    answers: dict[str, str]


class FeedbackRequest(BaseModel):
    label: Literal["fraud", "legit"]


def _wrap(fn, *args):
    try:
        return fn(*args)
    except NotFound as e:
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e


@app.get("/api/health")
def health():
    svc = service()
    return {"status": "ok", "version": __version__, "model": type(svc.model).__name__, "decisions": len(svc.journal)}


@app.get("/api/meta")
def meta():
    return service().meta()


@app.post("/api/assess")
def assess(req: AssessRequest):
    payload = req.model_dump()
    return _wrap(service().assess, payload, not payload.pop("dry_run"))


@app.get("/api/decisions")
def decisions():
    return list(reversed(service().journal))


@app.post("/api/decisions/{decision_id}/answers")
def answers(decision_id: str, req: AnswersRequest):
    return _wrap(service().answer, decision_id, req.answers)


@app.post("/api/decisions/{decision_id}/feedback")
def feedback(decision_id: str, req: FeedbackRequest):
    return _wrap(service().feedback, decision_id, req.label)


@app.get("/api/graph/{account_id}")
def graph(account_id: str):
    return _wrap(service().graph, account_id)


@app.get("/api/model")
def model_info():
    return service().metrics


@app.post("/api/reset")
def reset():
    service().reset()
    return {"status": "reset"}


# Собранный фронтенд (npm run build) отдаётся тем же сервером: один процесс для демо.
if config.FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=config.FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(status_code=404)
        target = config.FRONTEND_DIST / path
        if path and target.is_file():
            return FileResponse(target)
        return FileResponse(config.FRONTEND_DIST / "index.html")
