"""
FastAPI: backend stateless. Mantiene un buffer en memoria con días recibidos
del bot, que la PWA "tira" y guarda en localStorage.

Endpoints:
  POST /api/ingest   El bot envía un mensaje crudo. Se parsea y guarda en buffer.
  GET  /api/pull     La PWA pide los días pendientes y los recibe. Limpia buffer.
  POST /api/parse    Parsea un mensaje sin guardarlo (usado por "Pegar mensaje" en PWA).
  GET  /api/health   Estado.
  GET  /              Sirve la PWA.
"""
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from pathlib import Path

import parser as msg_parser

STATIC_DIR = Path(__file__).parent / "static"

# Buffer en memoria: {dia_num: parsed_day}
# Se mantiene mientras el server está vivo. Se limpia al hacer /api/pull.
_buffer: dict[int, dict] = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(title="Rutina API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class TextRequest(BaseModel):
    text: str


@app.post("/api/ingest")
def ingest(req: TextRequest):
    """El bot envía un mensaje del entrenador. Lo parseamos y guardamos en buffer."""
    try:
        parsed = msg_parser.parse_message(req.text)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    _buffer[parsed["dia"]] = parsed
    return {
        "ok": True,
        "dia": parsed["dia"],
        "nombre_dia": parsed["nombre_dia"],
        "ejercicios": len(parsed["ejercicios"]),
        "buffer_size": len(_buffer),
    }


@app.get("/api/pull")
def pull():
    """Devuelve los días en buffer y los limpia."""
    days = sorted(_buffer.values(), key=lambda d: d["dia"])
    _buffer.clear()
    return {"days": days}


@app.post("/api/parse")
def parse_only(req: TextRequest):
    """Parsea un mensaje sin tocar el buffer (lo usa la PWA en 'Pegar mensaje')."""
    try:
        return msg_parser.parse_message(req.text)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@app.get("/api/health")
def health():
    return {"ok": True, "buffer_size": len(_buffer)}


# ===== Estáticos (PWA) =====

@app.get("/")
def index():
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/sw.js")
def service_worker():
    return FileResponse(
        STATIC_DIR / "sw.js",
        media_type="application/javascript",
        headers={"Cache-Control": "no-cache"},
    )


@app.get("/manifest.json")
def manifest():
    return FileResponse(STATIC_DIR / "manifest.json", media_type="application/manifest+json")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
