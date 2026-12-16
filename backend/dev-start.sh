#!/bin/sh
# Only used by the private, ephemeral development task.
set -eu
export JWT_SECRET="$(python -c 'import secrets; print(secrets.token_hex(48))')"
export DATABASE_URL=sqlite:////tmp/perwer-dev.db
redis-server --bind 127.0.0.1 --save "" --appendonly no --dir /tmp --daemonize yes --pidfile /tmp/redis.pid
python -m alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port 8080
