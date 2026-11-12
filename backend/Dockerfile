FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN apt-get update \
    && apt-get install -y --no-install-recommends libgomp1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY requirements.txt ./requirements.txt
# The production image intentionally installs runtime requirements only; test tools are in requirements-dev.txt.
RUN pip install --no-cache-dir --retries 10 --timeout 300 -r requirements.txt

RUN useradd --system --create-home --uid 10001 appuser \
    && mkdir -p /app/storage/uploads \
    && chown -R appuser:appuser /app

COPY --chown=appuser:appuser core.py ./core.py
COPY --chown=appuser:appuser app ./app
COPY --chown=appuser:appuser models ./models
COPY --chown=appuser:appuser alembic ./alembic
COPY --chown=appuser:appuser alembic.ini ./alembic.ini

USER appuser
EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port 8000"]
