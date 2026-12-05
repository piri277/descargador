import asyncio
import json
import os
import threading
import uuid
from pathlib import Path
from typing import Literal

import yt_dlp
from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, StreamingResponse
from starlette.background import BackgroundTask

DOWNLOADS = Path(__file__).parent / "downloads"
QUALITIES = {"best": None, "1080": 1080, "720": 720, "480": 480}

app = FastAPI()
# shortcut: jobs viven en memoria; se pierden al reiniciar y un job nunca descargado deja su archivo en downloads/
jobs: dict[str, dict] = {}


def build_format(fmt: str, quality: str) -> str:
    if fmt == "audio":
        return "bestaudio/best"
    h = f"[height<={QUALITIES[quality]}]" if QUALITIES[quality] else ""
    # H.264 + AAC primero para que cualquier reproductor lo abra
    return f"bestvideo[vcodec^=avc1]{h}+bestaudio[acodec^=mp4a]/best[vcodec^=avc1]{h}/bestvideo{h}+bestaudio/best{h}/best"


def run_job(job_id: str, url: str, fmt: str, quality: str) -> None:
    job = jobs[job_id]

    def hook(d):
        if d["status"] == "downloading":
            total = d.get("total_bytes") or d.get("total_bytes_estimate")
            if total:
                job["progress"] = round(d["downloaded_bytes"] * 100 / total, 1)
        elif d["status"] == "finished":
            job["state"] = "processing"

    opts = {
        "format": build_format(fmt, quality),
        "outtmpl": str(DOWNLOADS / f"{job_id}.%(ext)s"),
        "quiet": True,
        "noplaylist": True,
        "progress_hooks": [hook],
        # Sin forzar player_client: android/ios solo devuelven 360p y rompen el audio
    }
    if fmt == "audio":
        opts["postprocessors"] = [{"key": "FFmpegExtractAudio", "preferredcodec": "mp3", "preferredquality": "192"}]
    else:
        opts["merge_output_format"] = "mp4"

    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=True)
        path = Path(info["requested_downloads"][0]["filepath"])
        job.update(state="done", progress=100, path=str(path), name=f"{info.get('title') or 'descarga'}{path.suffix}")
    except Exception as e:
        print(f"Error en job {job_id}: {e}")
        job.update(state="error", error="No se pudo descargar. Verifica el enlace o actualiza yt-dlp.")


@app.post("/api/start")
def start(url: str, format: Literal["video", "audio"] = "video", quality: Literal["best", "1080", "720", "480"] = "best"):
    if not url.startswith(("http://", "https://")):
        raise HTTPException(400, "Enlace inválido.")
    DOWNLOADS.mkdir(exist_ok=True)
    job_id = uuid.uuid4().hex
    jobs[job_id] = {"state": "downloading", "progress": 0}
    threading.Thread(target=run_job, args=(job_id, url, format, quality), daemon=True).start()
    return {"id": job_id}


@app.get("/api/progress/{job_id}")
async def progress(job_id: str):
    if job_id not in jobs:
        raise HTTPException(404, "Job no existe.")

    async def stream():
        while True:
            job = jobs[job_id]
            yield f"data: {json.dumps({k: job.get(k) for k in ('state', 'progress', 'error')})}\n\n"
            if job["state"] in ("done", "error"):
                return
            await asyncio.sleep(0.5)

    return StreamingResponse(stream(), media_type="text/event-stream")


@app.get("/api/file/{job_id}")
def file(job_id: str):
    job = jobs.get(job_id)
    if not job or job["state"] != "done":
        raise HTTPException(404, "Archivo no disponible.")
    jobs.pop(job_id)
    # Se borra del disco al terminar de enviarse
    return FileResponse(job["path"], filename=job["name"], media_type="application/octet-stream",
                        background=BackgroundTask(os.remove, job["path"]))
