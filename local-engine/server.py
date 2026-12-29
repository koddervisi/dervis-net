#!/usr/bin/env python3
"""Minimal FastAPI local bridge for Dervis Net GPU AI Engine (127.0.0.1:8787)."""

from __future__ import annotations

import io
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image

from pipeline import LocalDeblurEngine

app = FastAPI(title="Dervis Net Local GPU AI Engine", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://koddervisi.github.io",
        "http://127.0.0.1:5131",
        "http://localhost:5131",
        "http://127.0.0.1:4173",
        "http://localhost:4173",
    ],
    allow_origin_regex=r"^http://(127\.0\.0\.1|localhost)(:\d+)?$",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["X-Sharpness-Before", "X-Sharpness-After"],
)

_engine: LocalDeblurEngine | None = None


def get_engine() -> LocalDeblurEngine:
    global _engine
    if _engine is None:
        _engine = LocalDeblurEngine()
    return _engine


@app.get("/health")
def health() -> dict[str, object]:
    eng = get_engine()
    return {
        "ok": True,
        "device": str(eng.device),
        "gpu_name": eng.gpu_name,
        "vram_gb": eng.vram_gb,
        "models": eng.cached_models(),
    }


@app.post("/deblur")
async def deblur_endpoint(
    file: UploadFile = File(...),
    mode: str = Form("defocus"),
    face_restore: bool = Form(True),
    fidelity: float = Form(0.78),
    format: str = Form("jpg"),
) -> Response:
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file")
    try:
        img = Image.open(io.BytesIO(raw))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image: {exc}") from exc

    eng = get_engine()
    out_img, before_score, after_score = eng.process_pil(
        img,
        mode=mode,
        face_restore=face_restore,
        fidelity=fidelity,
    )

    buf = io.BytesIO()
    if format.lower() == "png":
        out_img.save(buf, format="PNG")
        media = "image/png"
    else:
        save_kwargs: dict[str, object] = {"format": "JPEG", "quality": 95, "subsampling": 0}
        if out_img.info.get("exif"):
            save_kwargs["exif"] = out_img.info["exif"]
        out_img.save(buf, **save_kwargs)
        media = "image/jpeg"

    return Response(
        content=buf.getvalue(),
        media_type=media,
        headers={
            "X-Sharpness-Before": str(before_score),
            "X-Sharpness-After": str(after_score),
        },
    )
