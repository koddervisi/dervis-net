#!/usr/bin/env python3
"""Dervis Net — Local GPU AI Batch Deblur Pipeline (0 TL, offline, zero basicsr).

Models (loaded cleanly via Spandrel + OpenCV YuNet):
- defocus   : Restormer (single_image_defocus_deblurring.pth)
- motion    : NAFNet-REDS-width64 (NAFNet-REDS-width64.pth)
- denoise   : Restormer (real_denoising.pth)
- faces     : CodeFormer (codeformer.pth) + OpenCV YuNet 5-landmark FFHQ alignment

CLI batch example (30+ photos folder -> folder, EXIF preserved):
  python pipeline.py --input ./bulanik_30 --output ./net_30 --mode defocus --face-restore --fidelity 0.78
"""

from __future__ import annotations

import argparse
import os
import sys
import time
import urllib.request
from pathlib import Path
from typing import Callable

import cv2
import numpy as np
from PIL import Image, ImageOps

WEIGHTS_DIR = Path(__file__).resolve().parent / "weights"

MODEL_SPECS: dict[str, dict[str, str]] = {
    "defocus": {
        "filename": "single_image_defocus_deblurring.pth",
        "url": "https://huggingface.co/deepinv/Restormer/resolve/main/single_image_defocus_deblurring.pth",
        "label": "Restormer Defocus Deblur",
    },
    "motion": {
        "filename": "NAFNet-REDS-width64.pth",
        "url": "https://huggingface.co/nyanko7/nafnet-models/resolve/main/NAFNet-REDS-width64.pth",
        "label": "NAFNet-REDS Motion Deblur",
    },
    "denoise": {
        "filename": "real_denoising.pth",
        "url": "https://huggingface.co/deepinv/Restormer/resolve/main/real_denoising.pth",
        "label": "Restormer Real Denoising",
    },
    "codeformer": {
        "filename": "codeformer.pth",
        "url": "https://github.com/sczhou/CodeFormer/releases/download/v0.1.0/codeformer.pth",
        "label": "CodeFormer Face Restore",
    },
    "yunet": {
        "filename": "face_detection_yunet_2023mar.onnx",
        "url": "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx",
        "label": "OpenCV YuNet Face Detector",
    },
}

# Standard FFHQ 512x512 5-point alignment template: [left_eye, right_eye, nose, left_mouth, right_mouth] (viewer coords)
FFHQ_TEMPLATE_512 = np.array(
    [
        [192.98138, 239.94708],
        [318.90277, 240.19360],
        [256.63416, 314.01935],
        [201.26117, 371.41043],
        [313.08905, 371.15118],
    ],
    dtype=np.float32,
)

SUPPORTED_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tif", ".tiff"}


def ensure_weight(key: str, weights_dir: Path = WEIGHTS_DIR) -> Path:
    spec = MODEL_SPECS[key]
    weights_dir.mkdir(parents=True, exist_ok=True)
    target = weights_dir / spec["filename"]
    if target.exists() and target.stat().st_size > 10_000:
        return target

    tmp = target.with_suffix(target.suffix + ".tmp")
    print(f"[Dervis Net] Downloading {spec['label']} -> {target.name} ...", flush=True)
    req = urllib.request.Request(spec["url"], headers={"User-Agent": "DervisNet/1.0"})
    with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        while True:
            chunk = resp.read(1024 * 512)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            if total > 0 and done % (1024 * 1024 * 10) < len(chunk):
                pct = min(100, int(done * 100 / total))
                print(f"  {target.name}: {pct}%", flush=True)
    os.replace(tmp, target)
    return target


def compute_laplacian_sharpness(rgb: np.ndarray) -> float:
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)
    lap = cv2.Laplacian(gray, cv2.CV_64F)
    return round(float(np.sqrt(max(0.0, float(lap.var())))), 2)


def make_tile_weight_mask(tile_h: int, tile_w: int, overlap: int) -> np.ndarray:
    """Smooth linear-ramp 2D weight mask so adjacent overlapped tiles stitch with zero seams."""
    wy = np.ones(tile_h, dtype=np.float32)
    wx = np.ones(tile_w, dtype=np.float32)
    ramp_y = min(overlap, tile_h // 2)
    ramp_x = min(overlap, tile_w // 2)
    if ramp_y > 1:
        r = np.linspace(0.05, 1.0, ramp_y, dtype=np.float32)
        wy[:ramp_y] = r
        wy[-ramp_y:] = r[::-1]
    if ramp_x > 1:
        r = np.linspace(0.05, 1.0, ramp_x, dtype=np.float32)
        wx[:ramp_x] = r
        wx[-ramp_x:] = r[::-1]
    return np.outer(wy, wx)[:, :, None]


def run_tiled_rgb(
    rgb: np.ndarray,
    tile_fn: Callable[[np.ndarray], np.ndarray],
    tile_size: int = 512,
    overlap: int = 48,
    pad_multiple: int = 16,
) -> np.ndarray:
    """Runs any RGB [H,W,3] float32 [0..1] restoration callable over arbitrary high-res images safely."""
    h, w, _ = rgb.shape
    if h <= tile_size and w <= tile_size:
        pad_h = (pad_multiple - h % pad_multiple) % pad_multiple
        pad_w = (pad_multiple - w % pad_multiple) % pad_multiple
        padded = np.pad(rgb, ((0, pad_h), (0, pad_w), (0, 0)), mode="reflect")
        out = tile_fn(padded)
        return np.clip(out[:h, :w, :], 0.0, 1.0)

    stride = max(64, tile_size - overlap)
    ys = list(range(0, max(1, h - tile_size + 1), stride))
    xs = list(range(0, max(1, w - tile_size + 1), stride))
    if ys[-1] + tile_size < h:
        ys.append(max(0, h - tile_size))
    if xs[-1] + tile_size < w:
        xs.append(max(0, w - tile_size))

    acc = np.zeros((h, w, 3), dtype=np.float32)
    wsum = np.zeros((h, w, 1), dtype=np.float32)

    for y0 in ys:
        y1 = min(h, y0 + tile_size)
        for x0 in xs:
            x1 = min(w, x0 + tile_size)
            patch = rgb[y0:y1, x0:x1, :]
            ph, pw, _ = patch.shape
            pad_h = (pad_multiple - ph % pad_multiple) % pad_multiple
            pad_w = (pad_multiple - pw % pad_multiple) % pad_multiple
            padded = np.pad(patch, ((0, pad_h), (0, pad_w), (0, 0)), mode="reflect")
            restored = tile_fn(padded)[:ph, :pw, :]
            mask = make_tile_weight_mask(ph, pw, overlap)
            acc[y0:y1, x0:x1, :] += restored * mask
            wsum[y0:y1, x0:x1, :] += mask

    return np.clip(acc / np.maximum(wsum, 1e-6), 0.0, 1.0)


def order_five_landmarks(pts: np.ndarray) -> np.ndarray:
    """Ensures eye/mouth pairs are strictly ordered left-to-right in viewer coordinates."""
    out = pts.astype(np.float32).copy()
    if out[0, 0] > out[1, 0]:
        out[[0, 1]] = out[[1, 0]]
    if out[3, 0] > out[4, 0]:
        out[[3, 4]] = out[[4, 3]]
    return out


def align_face_512(rgb: np.ndarray, landmarks_5: np.ndarray) -> tuple[np.ndarray, np.ndarray] | None:
    ordered = order_five_landmarks(landmarks_5)
    m, _ = cv2.estimateAffinePartial2D(ordered, FFHQ_TEMPLATE_512, method=cv2.LMEDS)
    if m is None:
        return None
    aligned = cv2.warpAffine(
        rgb,
        m,
        (512, 512),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REFLECT_101,
    )
    return aligned, m


def paste_face_back(canvas_rgb: np.ndarray, restored_512: np.ndarray, affine_m: np.ndarray) -> np.ndarray:
    h, w = canvas_rgb.shape[:2]
    inv_m = cv2.invertAffineTransform(affine_m)
    warped_face = cv2.warpAffine(
        restored_512,
        inv_m,
        (w, h),
        flags=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_REPLICATE,
    )

    # Soft elliptical interior mask avoids hard rectangular border lines around hair/neck.
    mask_512 = np.zeros((512, 512), dtype=np.float32)
    cv2.ellipse(mask_512, (256, 266), (205, 220), 0, 0, 360, 1.0, -1)
    mask_512 = cv2.GaussianBlur(mask_512, (49, 49), 18)
    warped_mask = cv2.warpAffine(
        mask_512,
        inv_m,
        (w, h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=0.0,
    )[:, :, None]

    blended = canvas_rgb.astype(np.float32) * (1.0 - warped_mask) + warped_face.astype(np.float32) * warped_mask
    return np.clip(blended, 0, 255).astype(np.uint8)


class LocalDeblurEngine:
    """Lazy-loading local GPU restoration engine using Spandrel + OpenCV YuNet."""

    def __init__(self, weights_dir: Path = WEIGHTS_DIR) -> None:
        import spandrel
        import spandrel_extra_arches
        import torch

        spandrel_extra_arches.install()
        self.torch = torch
        self.spandrel = spandrel
        self.weights_dir = weights_dir

        if torch.cuda.is_available():
            self.device = torch.device("cuda")
            self.gpu_name = torch.cuda.get_device_name(0)
            props = torch.cuda.get_device_properties(0)
            self.vram_gb = round(props.total_memory / (1024**3), 1)
        elif getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
            self.device = torch.device("mps")
            self.gpu_name = "Apple Silicon (MPS)"
            self.vram_gb = None
        else:
            self.device = torch.device("cpu")
            self.gpu_name = "CPU"
            self.vram_gb = None

        self._models: dict[str, object] = {}
        self._yunet: cv2.FaceDetectorYN | None = None

    def cached_models(self) -> list[str]:
        if not self.weights_dir.exists():
            return []
        found = []
        for k, spec in MODEL_SPECS.items():
            if (self.weights_dir / spec["filename"]).exists():
                found.append(k)
        return found

    def _get_spandrel_model(self, key: str):
        if key not in self._models:
            path = ensure_weight(key, self.weights_dir)
            desc = self.spandrel.ModelLoader(device=self.device).load_from_file(path)
            desc.to(self.device).eval()
            self._models[key] = desc
        return self._models[key]

    def _get_yunet(self) -> cv2.FaceDetectorYN:
        if self._yunet is None:
            path = ensure_weight("yunet", self.weights_dir)
            self._yunet = cv2.FaceDetectorYN.create(
                model=str(path),
                config="",
                input_size=(640, 640),
                score_threshold=0.72,
                nms_threshold=0.3,
                top_k=50,
            )
        return self._yunet

    def _infer_image_model(self, desc, patch_rgb_f32: np.ndarray) -> np.ndarray:
        torch = self.torch
        tensor = (
            torch.from_numpy(patch_rgb_f32)
            .permute(2, 0, 1)
            .unsqueeze(0)
            .to(self.device, dtype=torch.float32)
        )
        with torch.inference_mode():
            if self.device.type == "cuda" and getattr(desc, "supports_half", False):
                with torch.autocast(device_type="cuda", dtype=torch.float16):
                    out = desc(tensor)
            else:
                out = desc(tensor)
        out_np = out.float().clamp(0.0, 1.0).squeeze(0).permute(1, 2, 0).cpu().numpy()
        return out_np

    def _restore_faces(self, rgb_u8: np.ndarray, fidelity: float) -> np.ndarray:
        h, w = rgb_u8.shape[:2]
        # Detect faces on a bounded working copy for speed on 24MP-45MP wedding frames.
        det_scale = min(1.0, 1280.0 / max(h, w))
        det_w = max(32, int(round(w * det_scale)))
        det_h = max(32, int(round(h * det_scale)))
        bgr_small = cv2.cvtColor(cv2.resize(rgb_u8, (det_w, det_h)), cv2.COLOR_RGB2BGR)

        detector = self._get_yunet()
        detector.setInputSize((det_w, det_h))
        _, faces = detector.detect(bgr_small)
        if faces is None or len(faces) == 0:
            return rgb_u8

        cf_desc = self._get_spandrel_model("codeformer")
        torch = self.torch
        result = rgb_u8.copy()
        w_val = float(np.clip(fidelity, 0.3, 0.98))

        for face in faces:
            lm = face[4:14].reshape(5, 2) / det_scale
            aligned_pack = align_face_512(result, lm)
            if aligned_pack is None:
                continue
            aligned_rgb, affine_m = aligned_pack
            x_01 = (
                torch.from_numpy(aligned_rgb.astype(np.float32) / 255.0)
                .permute(2, 0, 1)
                .unsqueeze(0)
                .to(self.device)
            )
            with torch.inference_mode():
                # CodeFormer supports identity-fidelity knob w in [-1, 1] raw forward; fallback to descriptor(x_01).
                try:
                    raw = cf_desc.model(x_01 * 2.0 - 1.0, w=w_val, adain=True)
                    out_t = raw[0] if isinstance(raw, (tuple, list)) else raw
                    out_01 = (out_t.float() + 1.0) * 0.5
                except TypeError:
                    out_01 = cf_desc(x_01).float()
            restored_512 = (
                out_01.clamp(0.0, 1.0).squeeze(0).permute(1, 2, 0).cpu().numpy() * 255.0
            ).round().astype(np.uint8)
            result = paste_face_back(result, restored_512, affine_m)

        return result

    def process_pil(
        self,
        img: Image.Image,
        mode: str = "defocus",
        face_restore: bool = True,
        fidelity: float = 0.78,
        tile_size: int = 512,
    ) -> tuple[Image.Image, float, float]:
        exif_bytes = img.info.get("exif")
        oriented = ImageOps.exif_transpose(img).convert("RGB")
        rgb_u8 = np.asarray(oriented, dtype=np.uint8)
        before_score = compute_laplacian_sharpness(rgb_u8)

        model_key = mode if mode in ("defocus", "motion", "denoise") else "defocus"
        desc = self._get_spandrel_model(model_key)

        rgb_f32 = rgb_u8.astype(np.float32) / 255.0
        restored_f32 = run_tiled_rgb(
            rgb_f32,
            lambda patch: self._infer_image_model(desc, patch),
            tile_size=tile_size,
            overlap=48,
            pad_multiple=16,
        )
        restored_u8 = np.clip(restored_f32 * 255.0, 0, 255).round().astype(np.uint8)

        if face_restore:
            restored_u8 = self._restore_faces(restored_u8, fidelity=fidelity)

        after_score = compute_laplacian_sharpness(restored_u8)
        out_img = Image.fromarray(restored_u8, mode="RGB")
        if exif_bytes:
            out_img.info["exif"] = exif_bytes
        return out_img, before_score, after_score


def main() -> None:
    parser = argparse.ArgumentParser(description="Dervis Net — Local GPU AI Batch Deblur CLI")
    parser.add_argument("--input", required=True, help="Input blurry photo file or folder")
    parser.add_argument("--output", required=True, help="Output folder")
    parser.add_argument("--mode", choices=["defocus", "motion", "denoise"], default="defocus")
    parser.add_argument("--face-restore", action="store_true", help="Enable CodeFormer face recovery")
    parser.add_argument("--fidelity", type=float, default=0.78, help="CodeFormer identity fidelity (0.5..0.95)")
    parser.add_argument("--tile", type=int, default=512, help="VRAM tile size (384/512/768)")
    parser.add_argument("--format", choices=["jpg", "png"], default="jpg")
    args = parser.parse_args()

    in_path = Path(args.input)
    out_dir = Path(args.output)
    out_dir.mkdir(parents=True, exist_ok=True)

    files = [in_path] if in_path.is_file() else sorted(
        p for p in in_path.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )
    if not files:
        print(f"No supported photos found in {in_path}", file=sys.stderr)
        raise SystemExit(1)

    engine = LocalDeblurEngine()
    print(f"[Dervis Net] Device: {engine.device} ({engine.gpu_name}) | Files: {len(files)} | Mode: {args.mode}")

    for idx, src in enumerate(files, 1):
        t0 = time.perf_counter()
        with Image.open(src) as im:
            out_im, b_score, a_score = engine.process_pil(
                im,
                mode=args.mode,
                face_restore=args.face_restore,
                fidelity=args.fidelity,
                tile_size=args.tile,
            )
        ext = "jpg" if args.format == "jpg" else "png"
        dst = out_dir / f"dervis-net-{src.stem}.{ext}"
        save_kwargs: dict[str, object] = {}
        if ext == "jpg":
            save_kwargs["quality"] = 95
            save_kwargs["subsampling"] = 0
            if out_im.info.get("exif"):
                save_kwargs["exif"] = out_im.info["exif"]
        out_im.save(dst, **save_kwargs)
        dt = time.perf_counter() - t0
        gain = int(round((a_score - b_score) / max(0.05, b_score) * 100))
        print(f"  [{idx}/{len(files)}] {src.name} -> {dst.name} | sharpness {b_score} -> {a_score} ({gain:+d}%) | {dt:.2f}s")


if __name__ == "__main__":
    main()
