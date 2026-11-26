# Онлайн-демо Toqta: один контейнер, в котором API отдаёт и собранный интерфейс.
# Подходит для Hugging Face Spaces (порт 7860) и Render (порт из переменной PORT).

# 1. Сборка интерфейса
FROM node:20-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# 2. API, модель и готовый интерфейс
FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONIOENCODING=utf-8 \
    PORT=7860
WORKDIR /app
COPY backend/requirements.lock.txt backend/
RUN pip install --no-cache-dir -r backend/requirements.lock.txt
COPY backend/ backend/
COPY --from=web /app/frontend/dist frontend/dist

# Модель обучается при сборке (seed фиксирован). Тесты проверяют, что все демо-сценарии
# дают ожидаемую ступень: если нет, сборка остановится с понятной ошибкой.
RUN cd backend && python -m toqta.train && python -m pytest -q -p no:cacheprovider

# Hugging Face Spaces запускает контейнер от пользователя с UID 1000.
RUN useradd -m -u 1000 user && chown -R user /app
USER user

EXPOSE 7860
CMD ["sh", "-c", "python -m uvicorn toqta.api:app --app-dir backend --host 0.0.0.0 --port ${PORT}"]
