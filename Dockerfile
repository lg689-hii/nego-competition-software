FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN --mount=type=secret,id=proxy_ca if [ -f /run/secrets/proxy_ca ]; then export PIP_CERT=/run/secrets/proxy_ca; fi && pip install --no-cache-dir -r requirements.txt
COPY *.py ./
RUN mkdir -p dist /data && chown nobody /data
USER nobody
ENV ACCORD_DATA=/data PYTHONDONTWRITEBYTECODE=1
EXPOSE 3100
CMD ["python", "-m", "uvicorn", "server:app", "--host", "0.0.0.0", "--port", "3100", "--no-access-log"]
