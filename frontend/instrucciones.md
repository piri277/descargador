# Guía de Ejecución - Descargador

Requisitos: Python 3, Node, y `ffmpeg` instalado en el sistema (necesario para MP3 y para unir audio+video).

## Primera vez

    cd ~/Documentos/descargador
    python3 -m venv venv
    venv/bin/pip install -r backend/requirements.txt
    cd frontend && npm install

## Correr la app (un solo comando)

    ~/Documentos/descargador/dev.sh

Abre la URL que muestra Vite (normalmente http://localhost:5173). Ctrl+C apaga todo.

## Si fallan las descargas

    ~/Documentos/descargador/venv/bin/pip install -U yt-dlp

## Usar desde el celular (misma red WiFi)

Cambia `npm run dev` por `npm run dev -- --host` en `dev.sh` y abre la IP que muestra Vite.
Ojo: cualquiera en tu red podrá usar el descargador.
