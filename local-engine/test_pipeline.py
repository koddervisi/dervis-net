#!/usr/bin/env python3
"""Offline self-tests for Dervis Net local-engine tiling, alignment, and sharpness utilities."""

from __future__ import annotations

import numpy as np

from pipeline import (
    align_face_512,
    compute_laplacian_sharpness,
    order_five_landmarks,
    paste_face_back,
    run_tiled_rgb,
)


def test_tiled_identity_seam_free() -> None:
    rng = np.random.default_rng(42)
    img = rng.random((620, 740, 3), dtype=np.float32)
    out = run_tiled_rgb(img, lambda patch: patch, tile_size=256, overlap=48, pad_multiple=16)
    assert out.shape == img.shape
    max_err = float(np.max(np.abs(out - img)))
    assert max_err < 1e-4, f"Expected seam-free identity reconstruction, got max_err={max_err}"


def test_landmark_ordering_and_face_roundtrip() -> None:
    # Swapped eye/mouth inputs should normalize strictly left-to-right.
    swapped = np.array(
        [[320, 240], [190, 240], [255, 315], [312, 370], [202, 370]],
        dtype=np.float32,
    )
    ordered = order_five_landmarks(swapped)
    assert ordered[0, 0] < ordered[1, 0]
    assert ordered[3, 0] < ordered[4, 0]

    canvas = np.full((600, 600, 3), 120, dtype=np.uint8)
    canvas[200:400, 200:400] = [180, 140, 110]
    pack = align_face_512(canvas, swapped)
    assert pack is not None
    aligned, m = pack
    assert aligned.shape == (512, 512, 3)
    pasted = paste_face_back(canvas, aligned, m)
    assert pasted.shape == canvas.shape


def test_sharpness_metric() -> None:
    sharp = np.zeros((128, 128, 3), dtype=np.uint8)
    sharp[::4, :, :] = 255
    flat = np.full((128, 128, 3), 128, dtype=np.uint8)
    assert compute_laplacian_sharpness(sharp) > compute_laplacian_sharpness(flat) + 20.0


if __name__ == "__main__":
    test_tiled_identity_seam_free()
    test_landmark_ordering_and_face_roundtrip()
    test_sharpness_metric()
    print("test_pipeline.py: ALL 3 TESTS PASSED")
