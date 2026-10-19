FROM python:3.14-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
CMD ["daphne", "--websocket-max-message-size", "24000", "--websocket-max-frame-size", "24000", "-b", "0.0.0.0", "-p", "8000", "--websocket_connect_timeout", "10", "--ping-interval", "25", "--ping-timeout", "15", "config.asgi:application"]
