#!/usr/bin/env bash
# Levanta backend y frontend juntos. Ctrl+C apaga ambos.
cd "$(dirname "$0")"
venv/bin/uvicorn main:app --app-dir backend --reload --reload-dir backend &
trap 'kill $!' EXIT
cd frontend && npm run dev
