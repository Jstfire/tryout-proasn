"""Deterministic Figural SVG generators for Potensi Tes I (Matriks 3x3 6-opt 5x20=100), Tes IV (Rotasi 5x30=150), and Tes V (Pola Ringan 5x20=100)."""

from __future__ import annotations

import json
import random
from typing import Any

from . import assert_clean_content

SHAPES = ["L", "flag", "hook", "step", "key", "prong", "wedge", "arrow"]
CHIRAL_SHAPES = ["L", "flag", "step", "key"]  # Low D4 reflection IoU <= 0.60
ACCENTS = ["dot", "bar", "ring", "cross", "tri", "double_dot"]
FILLS = ["solid", "outline", "striped"]
COLORS = ["#0F2942", "#0D9488", "#2563EB", "#D97706"]


def dihedral_signature(rot: int, flip_x: bool, flip_y: bool) -> tuple[int, bool]:
    """Canonical D4 dihedral symmetry key: identical rendered silhouettes map to same (rot, flipX)."""
    if flip_x and flip_y:
        rot = (rot + 180) % 360
        flip_x = False
    elif flip_y:
        rot = (rot + 180) % 360
        flip_x = True
    return (rot % 360, bool(flip_x))


def motif_visual_key(spec: dict[str, Any]) -> tuple[Any, ...]:
    rot_norm, fx_norm = dihedral_signature(int(spec["rot"]), bool(spec["flipX"]), bool(spec.get("flipY", False)))
    return (
        spec["shape"],
        rot_norm,
        fx_norm,
        spec["accent"],
        spec["fill"],
        spec["color"],
        int(spec.get("count", 1)),
    )


def generate_tes1_matriks_pool(rng: random.Random) -> list[dict[str, Any]]:
    """
    100 unique 3x3 Figural Matrix items with 6 options A-F (5 sets x 20), matching BKN Sub Tes I:
      - matriks_latin_bentuk: 3 shapes cyclic per row/col
      - matriks_rotasi_baris: shape fixed per row, +90 deg clockwise per column
      - matriks_isian_baris: shape fixed per row, fill cycles (outline -> striped -> solid)
      - matriks_jumlah_baris: shape fixed per row, bottom dots progress 2 -> 3 -> 4 across columns
    """
    items: list[dict[str, Any]] = []
    used: set[tuple[Any, ...]] = set()
    modes = [
        "matriks_latin_bentuk",
        "matriks_rotasi_baris",
        "matriks_isian_baris",
        "matriks_jumlah_baris",
    ]
    fills3 = ["outline", "striped", "solid"]
    attempts = 0
    while len(items) < 100 and attempts < 20000:
        attempts += 1
        mode = modes[len(items) % len(modes)]
        shapes3 = rng.sample(SHAPES, 3)
        accent = rng.choice(ACCENTS)
        color = rng.choice(COLORS)
        base_r = rng.choice([0, 90, 180, 270])

        if mode == "matriks_latin_bentuk":
            fill_fixed = rng.choice(fills3)
            sig = (mode, tuple(shapes3), accent, fill_fixed, base_r, color)
            if sig in used:
                continue
            used.add(sig)
            cells = [
                {
                    "kind": "motif",
                    "shape": shapes3[(r + c) % 3],
                    "rot": base_r,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fill_fixed,
                    "color": color,
                    "count": 1,
                }
                for r in range(3)
                for c in range(3)
            ]
            target_spec = cells[8]  # shapes3[1]
            other_fill = [f for f in fills3 if f != fill_fixed][0]
            other_shape = [s for s in SHAPES if s not in shapes3][0]
            distractors = [
                {**target_spec, "shape": shapes3[0]},
                {**target_spec, "shape": shapes3[2]},
                {**target_spec, "shape": other_shape},
                {**target_spec, "rot": (base_r + 90) % 360},
                {**target_spec, "fill": other_fill},
            ]
            expl = (
                f"Setiap baris dan kolom memuat tepat 3 bentuk ({', '.join(shapes3)}) dengan orientasi "
                f"dan isian {fill_fixed} yang konsisten; posisi kanan bawah membutuhkan bentuk {target_spec['shape']}."
            )

        elif mode == "matriks_rotasi_baris":
            fill_fixed = rng.choice(fills3)
            sig = (mode, tuple(shapes3), accent, fill_fixed, base_r, color)
            if sig in used:
                continue
            used.add(sig)
            cells = [
                {
                    "kind": "motif",
                    "shape": shapes3[r],
                    "rot": (base_r + c * 90) % 360,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fill_fixed,
                    "color": color,
                    "count": 1,
                }
                for r in range(3)
                for c in range(3)
            ]
            target_spec = cells[8]  # shapes3[2], rot = (base_r + 180) % 360
            distractors = [
                {**target_spec, "rot": base_r},
                {**target_spec, "rot": (base_r + 90) % 360},
                {**target_spec, "rot": (base_r + 270) % 360},
                {**target_spec, "shape": shapes3[0]},
                {**target_spec, "shape": shapes3[1]},
            ]
            expl = (
                f"Tiap baris memakai bentuk tetap dan berputar +90 derajat searah jarum jam ke kanan; "
                f"baris ke-3 ({shapes3[2]}) di kolom ke-3 berada pada orientasi {target_spec['rot']} derajat."
            )

        elif mode == "matriks_isian_baris":
            sig = (mode, tuple(shapes3), accent, base_r, color)
            if sig in used:
                continue
            used.add(sig)
            cells = [
                {
                    "kind": "motif",
                    "shape": shapes3[r],
                    "rot": base_r,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fills3[(r + c) % 3],
                    "color": color,
                    "count": 1,
                }
                for r in range(3)
                for c in range(3)
            ]
            target_spec = cells[8]  # shapes3[2], fill = fills3[1] = "striped"
            distractors = [
                {**target_spec, "fill": "outline"},
                {**target_spec, "fill": "solid"},
                {**target_spec, "shape": shapes3[0]},
                {**target_spec, "shape": shapes3[1]},
                {**target_spec, "rot": (base_r + 90) % 360},
            ]
            expl = (
                f"Setiap baris memakai bentuk seragam dengan ketiga isian (outline, striped, solid) muncul tepat sekali; "
                f"baris ke-3 ({shapes3[2]}) kurang isian {target_spec['fill']}."
            )

        else:
            fill_fixed = rng.choice(["solid", "outline"])
            sig = (mode, tuple(shapes3), accent, fill_fixed, base_r, color)
            if sig in used:
                continue
            used.add(sig)
            cells = [
                {
                    "kind": "motif",
                    "shape": shapes3[r],
                    "rot": base_r,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fill_fixed,
                    "color": color,
                    "count": c + 2,  # 2, 3, 4 visible bottom dots
                }
                for r in range(3)
                for c in range(3)
            ]
            target_spec = cells[8]  # shapes3[2], count = 4
            distractors = [
                {**target_spec, "count": 2},
                {**target_spec, "count": 3},
                {**target_spec, "shape": shapes3[0]},
                {**target_spec, "shape": shapes3[1]},
                {**target_spec, "rot": (base_r + 90) % 360},
            ]
            expl = (
                f"Setiap baris mempertahankan bentuknya sementara titik penanda di bagian bawah bertambah 2 -> 3 -> 4 per kolom; "
                f"pojok kanan bawah memakai {shapes3[2]} dengan 4 titik penanda."
            )

        pool_opts = [("TARGET", target_spec)] + [(f"D{i}", d) for i, d in enumerate(distractors)]
        if len({motif_visual_key(sp) for _, sp in pool_opts}) != 6:
            continue

        rng.shuffle(pool_opts)
        keys = ["A", "B", "C", "D", "E", "F"]
        ans_key = "A"
        options = []
        for idx, (tag, spec) in enumerate(pool_opts):
            k = keys[idx]
            if tag == "TARGET":
                ans_key = k
            options.append({"key": k, "text": f"Gambar {k}", "svgSpec": spec})

        stem = "Perhatikan pola matriks gambar 3x3 di atas. Pilih satu dari enam (6) potongan gambar (A-F) yang paling tepat melengkapi bagian kanan bawah (?)!"
        assert_clean_content(stem, "tes1_matriks")
        assert_clean_content(expl, "tes1_matriks")
        items.append({
            "section_code": "potensi",
            "sub_category": "figural_matriks",
            "competency_tag": "figural_matriks",
            "question_type": "figural",
            "stem": stem,
            "svg_spec_json": json.dumps({"kind": "matrix3", "cells": cells[:8]}, separators=(",", ":")),
            "options": options,
            "correct_option": ans_key,
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Generator Potensi Tes I Matriks 3x3 6-Pilihan ProASN 2026",
        })
    assert len(items) == 100, f"Expected 100 matriks items, got {len(items)}"
    return items


def generate_tes4_rotasi_pool(rng: random.Random) -> list[dict[str, Any]]:
    """150 unique figural rotation / reflection matching items (5 sets x 30)."""
    items: list[dict[str, Any]] = []
    used: set[tuple[Any, ...]] = set()
    modes = ["rotasi", "cermin_h", "cermin_v", "identifikasi_rotasi"]
    while len(items) < 150:
        mode = modes[len(items) % len(modes)]
        shape = rng.choice(SHAPES if mode == "rotasi" else CHIRAL_SHAPES)
        accent = rng.choice(ACCENTS)
        fill = rng.choice(FILLS)
        color = rng.choice(COLORS)
        base_rot = rng.choice([0, 90, 180, 270])

        sig_id = (mode, shape, accent, fill, base_rot, color)
        if sig_id in used:
            continue
        used.add(sig_id)

        base_spec = {
            "kind": "motif",
            "shape": shape,
            "rot": base_rot,
            "flipX": False,
            "flipY": False,
            "accent": accent,
            "fill": fill,
            "color": color,
        }

        if mode == "rotasi":
            deg = rng.choice([90, 180, 270])
            direction = rng.choice(["searah jarum jam", "berlawanan jarum jam"])
            delta = deg if direction == "searah jarum jam" else (360 - deg) % 360
            target_rot, target_fx = dihedral_signature(base_rot + delta, False, False)
            stem = f"Perhatikan gambar acuan di atas. Manakah hasil rotasi {deg} derajat {direction}?"
            expl = f"Gambar acuan diputar {deg} derajat {direction} tanpa pencerminan dari {base_rot} derajat menjadi {target_rot} derajat."
        elif mode == "cermin_h":
            target_rot, target_fx = dihedral_signature(base_rot, True, False)
            stem = "Perhatikan gambar acuan di atas. Manakah hasil pencerminan horizontal (kiri <-> kanan)?"
            expl = "Pencerminan horizontal membalik posisi kiri dan kanan secara simetris tanpa membalik atas-bawah."
        elif mode == "cermin_v":
            target_rot, target_fx = dihedral_signature(base_rot, False, True)
            stem = "Perhatikan gambar acuan di atas. Manakah hasil pencerminan vertikal (atas <-> bawah)?"
            expl = "Pencerminan vertikal membalik posisi atas dan bawah secara simetris."
        else:
            deg = rng.choice([90, 180, 270])
            target_rot, target_fx = dihedral_signature(base_rot + deg, False, False)
            stem = "Pilih SATU gambar yang identik (hanya diputar tanpa pencerminan) dengan gambar acuan!"
            expl = f"Hanya satu opsi yang murni hasil rotasi {deg} derajat; tiga opsi lainnya mengalami pencerminan."

        target_spec = {**base_spec, "rot": target_rot, "flipX": target_fx, "flipY": False}
        all_d4 = [(r, fx) for r in (0, 90, 180, 270) for fx in (False, True)]
        if mode == "identifikasi_rotasi":
            candidates = [(r, not target_fx) for r in (0, 90, 180, 270)]
        elif mode == "rotasi" and shape not in CHIRAL_SHAPES:
            candidates = [(r, False) for r in (0, 90, 180, 270) if r != target_rot]
        else:
            candidates = [c for c in all_d4 if c != (target_rot, target_fx)]
        rng.shuffle(candidates)
        distractors = [{**base_spec, "rot": r, "flipX": fx, "flipY": False} for r, fx in candidates[:3]]

        pool_opts = [("TARGET", target_spec)] + [(f"D{i}", d) for i, d in enumerate(distractors)]
        # Verify 4 distinct visual silhouettes
        if len({motif_visual_key(sp) for _, sp in pool_opts}) != 4:
            continue

        rng.shuffle(pool_opts)
        keys = ["A", "B", "C", "D"]
        ans_key = "A"
        options = []
        for idx, (tag, spec) in enumerate(pool_opts):
            k = keys[idx]
            if tag == "TARGET":
                ans_key = k
            options.append({"key": k, "text": f"Gambar {k}", "svgSpec": spec})

        assert_clean_content(stem, "tes4_rotasi")
        assert_clean_content(expl, "tes4_rotasi")
        items.append({
            "section_code": "potensi",
            "sub_category": "figural_rotasi",
            "competency_tag": "figural_rotasi",
            "question_type": "figural",
            "stem": stem,
            "svg_spec_json": json.dumps(base_spec, separators=(",", ":")),
            "options": options,
            "correct_option": ans_key,
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Generator Potensi Tes IV Figural Rotasi ProASN 2026",
        })
    assert len(items) == 150
    return items


def generate_tes5_pola_pool(rng: random.Random) -> list[dict[str, Any]]:
    """
    100 unique lightweight visual pattern items (5 sets x 20, paired with 20 Verbal items = 40 per set in Tes V):
      - Single-rule visual sequence (rotate +90/-90 OR bottom count +1)
      - Clear single-attribute odd-one-out
    """
    items: list[dict[str, Any]] = []
    used: set[tuple[Any, ...]] = set()
    modes = ["deret_rotasi_tunggal", "deret_jumlah_tunggal", "klasifikasi_tunggal"]
    while len(items) < 100:
        mode = modes[len(items) % len(modes)]
        shape = rng.choice(SHAPES)
        accent = rng.choice(ACCENTS)
        color = rng.choice(COLORS)

        if mode == "deret_rotasi_tunggal":
            step_deg = rng.choice([90, 270])
            start_rot = rng.choice([0, 90, 180, 270])
            fill = rng.choice(FILLS)
            key_sig = (mode, shape, accent, fill, step_deg, start_rot, color)
            if key_sig in used:
                continue
            used.add(key_sig)
            frames = [
                {
                    "kind": "motif",
                    "shape": shape,
                    "rot": (start_rot + i * step_deg) % 360,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fill,
                    "color": color,
                    "count": 1,
                }
                for i in range(4)
            ]
            stem_spec = {"kind": "sequence", "frames": frames[:3]}
            target_spec = frames[3]
            distractors = [
                {**target_spec, "rot": (target_spec["rot"] + 90) % 360},
                {**target_spec, "rot": (target_spec["rot"] + 180) % 360},
                {**target_spec, "flipX": True},
            ]
            dir_txt = "90 derajat searah jarum jam" if step_deg == 90 else "90 derajat berlawanan jarum jam"
            stem = "Amati deret pola gambar di atas (Langkah 1 -> 2 -> 3 -> ?). Gambar manakah yang tepat melengkapi posisi ke-4?"
            expl = f"Setiap langkah gambar berputar {dir_txt} tanpa mengubah bentuk maupun isian."

        elif mode == "deret_jumlah_tunggal":
            rot = rng.choice([0, 90, 180, 270])
            fill = rng.choice(["solid", "outline"])
            key_sig = (mode, shape, accent, fill, rot, color)
            if key_sig in used:
                continue
            used.add(key_sig)
            frames = [
                {
                    "kind": "motif",
                    "shape": shape,
                    "rot": rot,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fill,
                    "color": color,
                    "count": i + 2,  # 2, 3, 4, 5 dots clearly visible from frame 1
                }
                for i in range(4)
            ]
            stem_spec = {"kind": "sequence", "frames": frames[:3]}
            target_spec = frames[3]
            distractors = [
                {**target_spec, "count": 2},
                {**target_spec, "count": 3},
                {**target_spec, "rot": (rot + 90) % 360, "count": 5},
            ]
            stem = "Amati penambahan titik penanda pada deret gambar di atas (Langkah 1 -> 2 -> 3 -> ?). Pilih gambar posisi ke-4!"
            expl = "Setiap langkah titik penanda di bagian bawah bertambah +1 secara berurutan (2 -> 3 -> 4 -> 5 titik) dengan orientasi tetap."

        else:
            odd_type = rng.choice(["flip", "fill", "accent"] if shape in CHIRAL_SHAPES else ["fill", "accent"])
            key_sig = (mode, shape, accent, odd_type, color, len(items) % 4)
            if key_sig in used:
                continue
            used.add(key_sig)
            rots = [0, 90, 180, 270]
            rng.shuffle(rots)
            normal_specs = [
                {"kind": "motif", "shape": shape, "rot": r, "flipX": False, "flipY": False, "accent": accent, "fill": "solid", "color": color}
                for r in rots[:3]
            ]
            if odd_type == "flip":
                odd_spec = {"kind": "motif", "shape": shape, "rot": rots[3], "flipX": True, "flipY": False, "accent": accent, "fill": "solid", "color": color}
                expl = "Tiga gambar hanya diputar (rotasi), sedangkan satu gambar dicerminkan terbalik."
            elif odd_type == "fill":
                odd_spec = {"kind": "motif", "shape": shape, "rot": rots[3], "flipX": False, "flipY": False, "accent": accent, "fill": "outline", "color": color}
                expl = "Tiga gambar berpola isian solid, sedangkan satu gambar bergaris luar (outline)."
            else:
                other_acc = [a for a in ACCENTS if a != accent][0]
                odd_spec = {"kind": "motif", "shape": shape, "rot": rots[3], "flipX": False, "flipY": False, "accent": other_acc, "fill": "solid", "color": color}
                expl = "Tiga gambar memiliki aksen yang sama, sedangkan satu gambar berbeda aksennya."
            stem_spec = None
            target_spec = odd_spec
            distractors = normal_specs
            stem = "Dari empat gambar berikut, pilih SATU gambar yang berbeda aturannya dari tiga gambar lainnya!"

        pool_opts = [("TARGET", target_spec)] + [(f"D{i}", d) for i, d in enumerate(distractors)]
        if len({motif_visual_key(sp) for _, sp in pool_opts}) != 4:
            continue

        rng.shuffle(pool_opts)
        keys = ["A", "B", "C", "D"]
        ans_key = "A"
        options = []
        for idx, (tag, spec) in enumerate(pool_opts):
            k = keys[idx]
            if tag == "TARGET":
                ans_key = k
            options.append({"key": k, "text": f"Gambar {k}", "svgSpec": spec})

        assert_clean_content(stem, "tes5_pola")
        assert_clean_content(expl, "tes5_pola")
        items.append({
            "section_code": "potensi",
            "sub_category": "figural_pola",
            "competency_tag": "figural_pola",
            "question_type": "figural",
            "stem": stem,
            "svg_spec_json": json.dumps(stem_spec, separators=(",", ":")) if stem_spec else None,
            "options": options,
            "correct_option": ans_key,
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Generator Potensi Tes V Figural Pola Ringan ProASN 2026",
        })
    assert len(items) == 100
    return items
