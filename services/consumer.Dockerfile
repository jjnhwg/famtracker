# One recipe for every consumer service. Build with: --build-arg SERVICE=<folder>
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /app
COPY common/requirements.txt .
RUN pip install -r requirements.txt
COPY common/consumer_loop.py .
ARG SERVICE
COPY ${SERVICE}/*.py ./
CMD ["python", "main.py"]
