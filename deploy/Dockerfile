# JSDLS 江苏省大数据中心一体化管理平台
# 构建：在项目根目录执行 docker build -f deploy/Dockerfile -t jsdls-bigdata-platform:1.0.0 .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    JSDLS_HOST=0.0.0.0 \
    JSDLS_PORT=8000 \
    JSDLS_DATA_DIR=/app/backend/data \
    JSDLS_DEPS=""

WORKDIR /app

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend ./backend
COPY frontend ./frontend
COPY run.py ./

RUN mkdir -p /app/backend/data
VOLUME ["/app/backend/data"]
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/api/health',timeout=3)" || exit 1

CMD ["python", "run.py", "8000"]
