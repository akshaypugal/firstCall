# Back end: Flask under gunicorn. Build from the repo root (docker-compose.yml does this).
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY src ./src
COPY scripts/create_user.py ./scripts/create_user.py

# uid 1000 so a .env readable only by the usual first Linux user can still be read when mounted.
RUN useradd --uid 1000 --no-create-home app && mkdir /data && chown app:app /data
USER app

ARG GIT_COMMIT=docker
ENV GIT_COMMIT=$GIT_COMMIT GTM_DATA_DIR=/data
VOLUME /data
EXPOSE 8000

HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=5 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)"]

CMD ["gunicorn", "--chdir", "src", "--workers", "3", "--threads", "4", "--timeout", "60", "--bind", "0.0.0.0:8000", "--worker-tmp-dir", "/dev/shm", "--access-logfile", "-", "wsgi:app"]
