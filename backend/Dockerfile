# Image deployed to AWS ECS Express Mode (pushed to ECR).
# All config comes from environment variables — see .env.example.
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY alembic.ini .
COPY alembic ./alembic
COPY app ./app

RUN useradd --create-home --uid 10001 appuser
USER appuser

EXPOSE 8000

# Migrations run on startup (RUN_MIGRATIONS=true, the default). Set it to
# "false" if you prefer to run `alembic upgrade head` as a one-off ECS task.
# --proxy-headers: trust X-Forwarded-* from the AWS load balancer.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
