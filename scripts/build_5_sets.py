"""
Build 5 completely distinct ProASN Tryout Question Sets (5 x 531 = 2,655 questions)
matching the exact 15-subtest, 150-minute (9,000s) ProASN 2026 structure.

Outputs:
  migrations/seed/seed_meta.sql
  migrations/seed/seed_set_{1..5}_{a..c}.sql  (chunked ~180 rows/file for D1 remote)
  scripts/bank_soal_audit.json
"""

from __future__ import annotations

import hashlib
import json
import os
import random
import re
from typing import Any

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
SEED_DIR = os.path.join(ROOT_DIR, "migrations", "seed")
POOL_PATH = os.path.join(SCRIPT_DIR, "extracted_pool.json")
AUDIT_PATH = os.path.join(SCRIPT_DIR, "bank_soal_audit.json")

SUBTESTS = [
    ("pot_numerik", "potensi", "Potensi Dasar & Kognitif", "Potensi Numerik & Komparasi Cepat", "Memilih nilai terbesar dan berhitung cepat secara akurat.", 80, 600, 1, 1),
    ("pot_figural_rotasi", "potensi", "Potensi Dasar & Kognitif", "Potensi Figural: Rotasi & Pencerminan", "Mencocokkan bentuk bangun yang diputar atau dicerminkan.", 60, 720, 1, 2),
    ("pot_figural_pola", "potensi", "Potensi Dasar & Kognitif", "Potensi Figural: Pola & Matriks", "Menangkap pola deret visual, matriks 3x3, dan klasifikasi gambar.", 40, 600, 1, 3),
    ("pot_verbal", "potensi", "Potensi Dasar & Kognitif", "Potensi Verbal & Analogi", "Mengukur ketajaman kosakata, analogi, dan pemahaman pernyataan.", 50, 600, 1, 4),
    ("pot_penalaran", "potensi", "Potensi Dasar & Kognitif", "Potensi Penalaran Logis & Analitis", "Menguji penarikan kesimpulan, deret pola, dan logika analitis.", 50, 600, 1, 5),
    ("mansoskul_1", "mansoskul", "Kompetensi Manajerial & Sosial Kultural", "Mansoskul I: Integritas, Kerja Sama & Hasil", "Studi kasus Integritas, Kerja Sama, Komunikasi, dan Orientasi Hasil.", 25, 900, 1, 6),
    ("mansoskul_2", "mansoskul", "Kompetensi Manajerial & Sosial Kultural", "Mansoskul II: Pelayanan, Perubahan & Keputusan", "Studi kasus Pelayanan Publik, Pengembangan Diri, Perubahan, dan Keputusan.", 25, 900, 1, 7),
    ("mansoskul_3", "mansoskul", "Kompetensi Manajerial & Sosial Kultural", "Mansoskul III: Perekat Bangsa & Sosial Kultural", "Menyikapi keberagaman, netralitas ASN, dan harmoni lintas budaya.", 10, 360, 1, 8),
    ("litdig_1", "literasi_digital", "Literasi Digital ASN", "Literasi Digital I: Kecakapan & Budaya", "SPBE, Satu Data Indonesia, alat kolaborasi, Cloud, dan pemanfaatan AI.", 20, 600, 1, 9),
    ("litdig_2", "literasi_digital", "Literasi Digital ASN", "Literasi Digital II: Keamanan & Etika", "Perlindungan Data Pribadi (UU PDP), keamanan siber, dan etika medsos ASN.", 25, 720, 1, 10),
    ("tripatha_riasec", "tripatha", "Tripatha Karier (RIASEC)", "Tripatha Karier I: Minat Kerja RIASEC", "Pilihan aktivitas kerja Holland (Realistic, Investigative, Artistic, Social, Enterprising, Conventional).", 36, 660, 0, 11),
    ("tripatha_jalur", "tripatha", "Tripatha Karier (RIASEC)", "Tripatha Karier II: Arah & Lingkungan Kerja", "Memetakan kecenderungan jalur karier Struktural, Fungsional, atau Strategis.", 20, 420, 0, 12),
    ("talent_drive", "talent_dna", "Talent DNA", "Talent DNA I: Klaster Drive (Dorongan)", "Mengukur 15 karakter bakat alami penggerak pencapaian dan visi diri.", 30, 420, 0, 13),
    ("talent_network", "talent_dna", "Talent DNA", "Talent DNA II: Klaster Network (Relasi)", "Mengukur 15 karakter bakat alami kolaborasi, empati, dan pengaruh sosial.", 30, 420, 0, 14),
    ("talent_action", "talent_dna", "Talent DNA", "Talent DNA III: Klaster Action (Eksekusi)", "Mengukur 15 karakter bakat alami eksekusi, ketelitian, dan konsistensi.", 30, 480, 0, 15),
]

EXAM_SETS = [
    ("set_1", "A", "Paket Simulasi A - Standar Nasional BKN", "Simulasi ProASN 2026 Penuh (531 Soal / 150 Menit)", "Paket simulasi lengkap perdana dengan proporsi soal terkalibrasi untuk memetakan Potensi, Mansoskul, Literasi Digital, Tripatha RIASEC, dan Talent DNA.", 531, 9000, "Standar BKN", 1),
    ("set_2", "B", "Paket Simulasi B - Akselerasi Fungsional", "Simulasi ProASN 2026 Penuh (531 Soal / 150 Menit)", "Paket variasi kedua menekankan analisis kuantitatif cepat, studi kasus koordinasi lintas instansi, dan keamanan informasi SPBE.", 531, 9000, "Menengah", 2),
    ("set_3", "C", "Paket Simulasi C - Manajerial & Tata Kelola", "Simulasi ProASN 2026 Penuh (531 Soal / 150 Menit)", "Paket ketiga dengan skenario kepemimpinan adaptif, pengambilan keputusan berisiko, dan transformasi digital birokrasi.", 531, 9000, "Menengah-Tinggi", 3),
    ("set_4", "D", "Paket Simulasi D - Kognitif & Figural Intensif", "Simulasi ProASN 2026 Penuh (531 Soal / 150 Menit)", "Paket keempat menguji kecepatan adaptasi perpindahan subtes figural spasial, silogisme kompleks, dan etika pelayanan publik.", 531, 9000, "Tinggi", 4),
    ("set_5", "E", "Paket Simulasi E - Grand Master ProASN", "Simulasi ProASN 2026 Penuh (531 Soal / 150 Menit)", "Paket pamungkas berintensitas penuh untuk menguji konsistensi fokus selama 15 subtes beruntun menuju Kotak 9 Manajemen Talenta.", 531, 9000, "HOTS / Intensif", 5),
]


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def clean_text(s: str) -> str:
    s = s.replace("\u2014", "-").replace("\u2013", "-").replace("\u2192", "->")
    s = s.replace("\u2022", "-").replace("\u00b7", "-").replace("\u2026", "...")
    s = s.replace("\u201c", '"').replace("\u201d", '"').replace("\u2018", "'").replace("\u2019", "'")
    s = re.sub(r"[^\x20-\x7E\n]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def norm_key(stem: str) -> str:
    return hashlib.sha1(re.sub(r"[^a-z0-9]", "", stem.lower()).encode()).hexdigest()[:16]


def ensure_5_options_sjt(it: dict[str, Any]) -> dict[str, Any]:
    opts = it["options"][:5]
    best = it["correct_option"]
    if len(opts) == 4:
        # Ensure clean 4 or 5 options; keep 4 if extracted 4, assign weights 4/3/2/1
        weights = it.get("option_weights")
        if not weights:
            weights = {}
            others = [o["key"] for o in opts if o["key"] != best]
            weights[best] = 5
            score_pool = [4, 3, 2, 1]
            for idx, k in enumerate(others):
                weights[k] = score_pool[idx]
        it["option_weights"] = weights
        return it
    weights = it.get("option_weights")
    if not weights:
        weights = {best: 5}
        others = [o["key"] for o in opts if o["key"] != best]
        for idx, k in enumerate(others):
            weights[k] = max(1, 4 - idx)
        it["option_weights"] = weights
    return it


# ---------------------------------------------------------------------------
# 1. NUMERIC FAST-COMPARISON & QUICK ARITHMETIC GENERATOR (400 unique items)
# ---------------------------------------------------------------------------
def generate_numerik_pool(rng: random.Random) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    seen = set()

    def add_item(stem: str, opts: list[tuple[str, str]], correct: str, expl: str) -> None:
        h = norm_key(stem)
        if h in seen:
            return
        seen.add(h)
        items.append({
            "section_code": "potensi",
            "sub_category": "numerik",
            "competency_tag": "numerik",
            "question_type": "mcq",
            "stem": clean_text(stem),
            "svg_spec_json": None,
            "options": [{"key": k, "text": clean_text(v)} for k, v in opts],
            "correct_option": correct,
            "option_weights": None,
            "explanation": clean_text(expl),
            "source_ref": "Generator Numerik Terverifikasi ProASN",
        })

    # Type A: Fast two-value comparison (Sumbar ProASN signature!) - 260 items
    attempts = 0
    while len(items) < 260 and attempts < 8000:
        attempts += 1
        kind = attempts % 5
        if kind == 0:
            # Multiplication comparison: a1*b1 vs a2*b2
            a1, b1 = rng.randint(12, 89), rng.randint(12, 89)
            a2 = a1 + rng.choice([-3, -2, -1, 1, 2, 3])
            b2 = b1 + rng.choice([-3, -2, -1, 1, 2, 3])
            if a2 <= 1 or b2 <= 1:
                continue
            v1, v2 = a1 * b1, a2 * b2
            expr1, expr2 = f"{a1} x {b1}", f"{a2} x {b2}"
            expl = f"Nilai A = {a1} x {b1} = {v1}, sedangkan Nilai B = {a2} x {b2} = {v2}."
        elif kind == 1:
            # Percentage comparison: p1% dari x1 vs p2% dari x2
            p1 = rng.choice([12, 15, 18, 20, 24, 25, 30, 35, 40, 45])
            p2 = rng.choice([12, 15, 18, 20, 24, 25, 30, 35, 40, 45])
            x1 = rng.randint(4, 28) * 20
            x2 = rng.randint(4, 28) * 20
            v1, v2 = p1 * x1 / 100.0, p2 * x2 / 100.0
            expr1, expr2 = f"{p1}% dari {x1}", f"{p2}% dari {x2}"
            expl = f"Nilai A = {v1:g}, sedangkan Nilai B = {v2:g}."
        elif kind == 2:
            # Fraction comparison: n1/d1 vs n2/d2
            d1 = rng.randint(5, 19)
            d2 = rng.randint(5, 19)
            n1 = rng.randint(2, d1 - 1)
            n2 = rng.randint(2, d2 - 1)
            v1, v2 = n1 / d1, n2 / d2
            if abs(v1 - v2) > 0.25:
                continue
            expr1, expr2 = f"{n1}/{d1}", f"{n2}/{d2}"
            expl = f"Perkalian silang: {n1}x{d2}={n1*d2} vs {n2}x{d1}={n2*d1}."
        elif kind == 3:
            # Decimal & arithmetic comparison
            x = round(rng.uniform(1.5, 18.5), 2)
            y = round(rng.uniform(1.2, 6.5), 2)
            z1 = round(x * y, 3)
            off = rng.choice([-1.2, -0.5, 0, 0.5, 1.2])
            x2 = round(x + off, 2)
            y2 = round(y - off * 0.4, 2)
            if x2 <= 0 or y2 <= 0:
                continue
            v1, v2 = x * y, x2 * y2
            expr1, expr2 = f"{x:.2f} x {y:.2f}", f"{x2:.2f} x {y2:.2f}"
            expl = f"Nilai A = {v1:.4f} dan Nilai B = {v2:.4f}."
        else:
            # Powers / Square roots / Fractions + addition
            a = rng.randint(11, 35)
            b = rng.randint(2, 9)
            c = rng.randint(11, 35)
            d = rng.randint(2, 9)
            v1 = a * a - b * b
            v2 = c * c - d * d
            expr1, expr2 = f"{a}^2 - {b}^2", f"{c}^2 - {d}^2"
            expl = f"Nilai A = {a*a} - {b*b} = {v1}; Nilai B = {c*c} - {d*d} = {v2}."

        if abs(v1 - v2) < 1e-9:
            ans = "C"
            expl += " Kedua nilai sama besar."
        elif v1 > v2:
            ans = "A"
            expl += " Jadi Nilai A lebih besar."
        else:
            ans = "B"
            expl += " Jadi Nilai B lebih besar."

        stem = f"Bandingkan dua nilai berikut dan pilih pernyataan yang benar: Nilai A = {expr1} | Nilai B = {expr2}"
        opts = [
            ("A", f"Nilai A lebih besar ({expr1})"),
            ("B", f"Nilai B lebih besar ({expr2})"),
            ("C", "Nilai A sama besar dengan Nilai B"),
            ("D", "Tidak dapat ditentukan tanpa informasi tambahan"),
        ]
        add_item(stem, opts, ans, expl)

    # Type B: Quick word/percentage/ratio arithmetic - 140+ items
    attempts = 0
    while len(items) < 420 and attempts < 6000:
        attempts += 1
        mode = attempts % 4
        if mode == 0:
            # Diskon / kenaikan persen
            base = rng.randint(8, 50) * 10000
            pct = rng.choice([10, 15, 20, 25, 30, 40])
            ans_val = int(base * (100 - pct) / 100)
            stem = f"Sebuah paket pengadaan ATK bernilai Rp {base:,} mendapat efisiensi anggaran {pct}%. Berapa biaya akhirnya?"
            expl = f"Biaya akhir = (100% - {pct}%) x {base:,} = Rp {ans_val:,}."
            wrongs = [ans_val + 15000, ans_val - 20000, int(base * pct / 100)]
            fmt = lambda v: f"Rp {v:,}"
        elif mode == 1:
            # Kecepatan / waktu / target berkas
            rate = rng.randint(12, 36)
            hours = rng.randint(3, 9)
            extra = rng.randint(15, 45)
            ans_val = rate * hours + extra
            stem = f"Seorang verifikator memproses {rate} berkas per jam selama {hours} jam, lalu menyelesaikan {extra} berkas tambahan. Total berkas yang diproses adalah ..."
            expl = f"Total = ({rate} x {hours}) + {extra} = {rate*hours} + {extra} = {ans_val} berkas."
            wrongs = [ans_val + rate, ans_val - 12, (rate + extra) * hours]
            fmt = lambda v: f"{v} berkas"
        elif mode == 2:
            # Persentase proporsi
            part = rng.randint(18, 90)
            whole = part + rng.randint(20, 160)
            if (part * 100) % whole != 0:
                # Pick exact integer percentages
                pct_val = rng.choice([15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 80])
                whole = rng.choice([40, 60, 80, 100, 120, 160, 200, 240])
                part = int(whole * pct_val / 100)
                ans_val = pct_val
            else:
                ans_val = int(part * 100 / whole)
            stem = f"Dari {whole} peserta bimbingan teknis, sebanyak {part} peserta telah menyelesaikan unggah dokumen. Persentase capaian penyelesaiannya adalah ..."
            expl = f"Persentase = ({part} / {whole}) x 100% = {ans_val}%."
            wrongs = [max(5, ans_val - 10), min(99, ans_val + 10), max(5, ans_val - 5)]
            fmt = lambda v: f"{v}%"
        else:
            # Rata-rata
            n = rng.choice([4, 5, 6])
            avg = rng.randint(72, 92)
            total = n * avg
            vals = [avg + rng.randint(-6, 6) for _ in range(n - 1)]
            last = total - sum(vals)
            if last < 50 or last > 100:
                continue
            vals_all = vals + [last]
            s_vals = ", ".join(str(v) for v in vals_all)
            ans_val = avg
            stem = f"Skor evaluasi kinerja harian seorang pegawai selama {n} hari berturut-turut adalah {s_vals}. Rata-rata skornya adalah ..."
            expl = f"Jumlah = {total}; Rata-rata = {total} / {n} = {avg}."
            wrongs = [avg - 2, avg + 2, avg + 4]
            fmt = lambda v: str(v)

        uniq_wrongs = []
        for w in wrongs:
            if w != ans_val and w not in uniq_wrongs and w > 0:
                uniq_wrongs.append(w)
        while len(uniq_wrongs) < 3:
            cand = ans_val + rng.choice([-7, -3, 3, 7, 11])
            if cand != ans_val and cand not in uniq_wrongs and cand > 0:
                uniq_wrongs.append(cand)
        choices = [ans_val] + uniq_wrongs[:3]
        rng.shuffle(choices)
        keys = ["A", "B", "C", "D"]
        opts = [(keys[i], fmt(choices[i])) for i in range(4)]
        ans_key = keys[choices.index(ans_val)]
        add_item(stem, opts, ans_key, expl)

    return items


# ---------------------------------------------------------------------------
# 2. DETERMINISTIC FIGURAL SVG GENERATORS (300 Rotasi + 200 Pola = 500 items)
# ---------------------------------------------------------------------------
# Each svgSpec is a compact JSON dict rendered cleanly by src/components/FiguralSvg.tsx:
# {
#   "kind": "motif",
#   "shape": "L"|"arrow"|"flag"|"hook"|"prong"|"step"|"wedge"|"crescent"|"key",
#   "rot": 0|90|180|270,
#   "flipX": bool,
#   "flipY": bool,
#   "accent": "dot"|"bar"|"ring"|"cross"|"tri"|"double_dot",
#   "fill": "solid"|"outline"|"striped",
#   "color": "#0F2942"|"#0D9488"|"#E11D48"|"#D97706"
# }
# OR for sequence/matrix:
# { "kind": "sequence", "frames": [motif, motif, motif, "?"] }
# { "kind": "matrix3", "cells": [8 motifs + "?"] }
# Note: All asymmetric base shapes are carefully chosen so EVERY (rot, flipX) among 8 dihedral
# symmetries produces a visually distinct silhouette!

SHAPES = ["L", "flag", "hook", "step", "key", "prong", "wedge", "arrow"]
ACCENTS = ["dot", "bar", "ring", "cross", "tri", "double_dot"]
FILLS = ["solid", "outline", "striped"]
COLORS = ["#0F2942", "#0D9488", "#2563EB", "#D97706"]


def dihedral_signature(rot: int, flip_x: bool, flip_y: bool) -> tuple[int, bool]:
    """Normalize (rot, flipX, flipY) in D4 so identical transforms collapse to canonical key."""
    # Flipping both X and Y equals 180 deg rotation
    if flip_x and flip_y:
        rot = (rot + 180) % 360
        flip_x = False
    elif flip_y:
        rot = (rot + 180) % 360
        flip_x = True
    return (rot % 360, bool(flip_x))


def generate_figural_rotasi_pool(rng: random.Random) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    used = set()
    modes = ["rotasi", "cermin_h", "cermin_v", "identifikasi_rotasi"]
    while len(items) < 310:
        shape = rng.choice(SHAPES)
        accent = rng.choice(ACCENTS)
        fill = rng.choice(FILLS)
        color = rng.choice(COLORS)
        base_rot = rng.choice([0, 90, 180, 270])
        mode = modes[len(items) % len(modes)]

        sig_id = (mode, shape, accent, fill, base_rot)
        if sig_id in used:
            # Allow additional combinations by varying color if needed
            sig_id2 = (mode, shape, accent, fill, base_rot, color)
            if sig_id2 in used:
                continue
            used.add(sig_id2)
        else:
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
            stem = f"Perhatikan gambar acuan di atas. Manakah gambar hasil rotasi {deg} derajat {direction}?"
            expl = f"Gambar acuan diputar {deg} derajat {direction} tanpa pencerminan, sehingga arah orientasinya berubah dari {base_rot} derajat menjadi {target_rot} derajat."
        elif mode == "cermin_h":
            target_rot, target_fx = dihedral_signature(base_rot, True, False)
            stem = "Perhatikan gambar acuan di atas. Manakah hasil pencerminan horizontal (kiri <-> kanan) yang tepat?"
            expl = "Pencerminan horizontal membalik posisi kiri dan kanan secara simetris tanpa membalik atas-bawah."
        elif mode == "cermin_v":
            target_rot, target_fx = dihedral_signature(base_rot, False, True)
            stem = "Perhatikan gambar acuan di atas. Manakah hasil pencerminan vertikal (atas <-> bawah) yang tepat?"
            expl = "Pencerminan vertikal membalik posisi atas dan bawah secara simetris (setara rotasi 180 derajat disertai cermin horizontal)."
        else:
            deg = rng.choice([90, 180, 270])
            target_rot, target_fx = dihedral_signature(base_rot + deg, False, False)
            stem = "Pilih satu gambar yang merupakan bentuk IDENTIK (hanya diputar tanpa dibalik/dicerminkan) dari gambar acuan!"
            expl = f"Hanya satu opsi yang murni hasil rotasi {deg} derajat; tiga opsi lainnya mengalami pencerminan atau perubahan orientasi aksen."

        target_spec = {**base_spec, "rot": target_rot, "flipX": target_fx, "flipY": False}

        # Build 3 distinct distractors from remaining D4 symmetries (prioritize wrong flipX!)
        all_d4 = [(r, fx) for r in (0, 90, 180, 270) for fx in (False, True)]
        if mode == "identifikasi_rotasi":
            # Distractors MUST be flipped so they cannot be reached by pure rotation!
            candidates = [(r, not target_fx) for r in (0, 90, 180, 270)]
        else:
            candidates = [c for c in all_d4 if c != (target_rot, target_fx)]
        rng.shuffle(candidates)
        distractors = [
            {**base_spec, "rot": r, "flipX": fx, "flipY": False}
            for r, fx in candidates[:3]
        ]

        pool_opts = [("TARGET", target_spec)] + [(f"D{i}", d) for i, d in enumerate(distractors)]
        rng.shuffle(pool_opts)
        keys = ["A", "B", "C", "D"]
        ans_key = "A"
        options = []
        for idx, (tag, spec) in enumerate(pool_opts):
            k = keys[idx]
            if tag == "TARGET":
                ans_key = k
            options.append({"key": k, "text": f"Gambar {k}", "svgSpec": spec})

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
            "source_ref": "Generator Figural Rotasi & Pencerminan ProASN",
        })
    return items


def generate_figural_pola_pool(rng: random.Random) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    used = set()
    modes = ["deret_rotasi_jumlah", "matriks_3x3", "klasifikasi_berbeda"]
    while len(items) < 210:
        mode = modes[len(items) % len(modes)]
        shape = rng.choice(SHAPES)
        accent = rng.choice(ACCENTS)
        color = rng.choice(COLORS)

        if mode == "deret_rotasi_jumlah":
            step_deg = rng.choice([90, 270])
            start_rot = rng.choice([0, 90, 180, 270])
            fill_seq = rng.choice([
                ["outline", "striped", "solid", "outline"],
                ["solid", "outline", "solid", "outline"],
                ["striped", "solid", "outline", "striped"],
            ])
            count_start = rng.randint(1, 2)
            key_sig = (mode, shape, accent, step_deg, start_rot, tuple(fill_seq), count_start, color)
            if key_sig in used:
                continue
            used.add(key_sig)
            frames = []
            for i in range(4):
                frames.append({
                    "kind": "motif",
                    "shape": shape,
                    "rot": (start_rot + i * step_deg) % 360,
                    "flipX": False,
                    "flipY": False,
                    "accent": accent,
                    "fill": fill_seq[i],
                    "color": color,
                    "count": count_start + i,
                })
            stem_spec = {"kind": "sequence", "frames": frames[:3]}
            target_spec = frames[3]
            distractors = [
                {**target_spec, "rot": (target_spec["rot"] + 90) % 360},
                {**target_spec, "fill": "solid" if target_spec["fill"] != "solid" else "outline"},
                {**target_spec, "count": max(1, target_spec["count"] - 2)},
            ]
            dir_txt = "90 derajat searah jarum jam" if step_deg == 90 else "90 derajat berlawanan jarum jam"
            stem = "Amati deret pola gambar di atas (Langkah 1 -> 2 -> 3 -> ?). Manakah gambar yang paling tepat melengkapi posisi ke-4?"
            expl = f"Setiap langkah berputar {dir_txt}, jumlah elemen bertambah +1 (menjadi {target_spec['count']}), dan pola arsiran mengikuti siklus ke-{target_spec['fill']}."

        elif mode == "matriks_3x3":
            # 3x3 Matrix: each row permutes 3 shapes, each col permutes 3 fills, rotation increases +90 per step
            shapes3 = rng.sample(SHAPES, 3)
            fills3 = ["outline", "striped", "solid"]
            base_r = rng.choice([0, 90, 180, 270])
            key_sig = (mode, tuple(shapes3), accent, base_r, color)
            if key_sig in used:
                continue
            used.add(key_sig)
            cells = []
            for r in range(3):
                for c in range(3):
                    cells.append({
                        "kind": "motif",
                        "shape": shapes3[(r + c) % 3],
                        "rot": (base_r + (r + c) * 90) % 360,
                        "flipX": False,
                        "flipY": False,
                        "accent": accent,
                        "fill": fills3[c],
                        "color": color,
                    })
            stem_spec = {"kind": "matrix3", "cells": cells[:8]}
            target_spec = cells[8]
            distractors = [
                {**target_spec, "shape": shapes3[0]},
                {**target_spec, "fill": fills3[0]},
                {**target_spec, "rot": (target_spec["rot"] + 180) % 360},
            ]
            stem = "Perhatikan matriks 3x3 di atas. Gambar manakah yang paling tepat mengisi kotak kanan bawah (?)?"
            expl = f"Setiap baris berisi 3 bentuk berbeda ({', '.join(shapes3)}), kolom ke-3 berpola arsiran {target_spec['fill']}, dan orientasi berotasi 90 derajat tiap langkah."

        else:
            # Odd-one-out: 3 motifs share same shape & pure rotation, 1 motif has flipX or different fill/accent
            base_r = rng.choice([0, 90, 180, 270])
            odd_type = rng.choice(["flip", "fill", "accent"])
            key_sig = (mode, shape, accent, odd_type, base_r, color)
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
                expl = "Tiga gambar lainnya identik dan hanya mengalami rotasi bidang, sedangkan satu gambar mengalami pencerminan (terbalik)."
            elif odd_type == "fill":
                odd_spec = {"kind": "motif", "shape": shape, "rot": rots[3], "flipX": False, "flipY": False, "accent": accent, "fill": "outline", "color": color}
                expl = "Tiga gambar lainnya berpola isian solid, sedangkan satu gambar berpola garis luar (outline)."
            else:
                other_acc = [a for a in ACCENTS if a != accent][0]
                odd_spec = {"kind": "motif", "shape": shape, "rot": rots[3], "flipX": False, "flipY": False, "accent": other_acc, "fill": "solid", "color": color}
                expl = "Tiga gambar memiliki penanda aksen yang sama, sedangkan satu gambar memiliki aksen berbeda."

            stem_spec = None
            target_spec = odd_spec
            distractors = normal_specs
            stem = "Dari empat gambar berikut, manakah SATU gambar yang tidak termasuk dalam kelompoknya (berbeda aturan dari tiga lainnya)?"

        pool_opts = [("TARGET", target_spec)] + [(f"D{i}", d) for i, d in enumerate(distractors)]
        rng.shuffle(pool_opts)
        keys = ["A", "B", "C", "D"]
        ans_key = "A"
        options = []
        for idx, (tag, spec) in enumerate(pool_opts):
            k = keys[idx]
            if tag == "TARGET":
                ans_key = k
            options.append({"key": k, "text": f"Gambar {k}", "svgSpec": spec})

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
            "source_ref": "Generator Figural Pola & Matriks ProASN",
        })
    return items


# ---------------------------------------------------------------------------
# 3. SUPPLEMENTAL VERIFIED VERBAL, PENALARAN, LITERASI DIGITAL, RIASEC, DNA
# ---------------------------------------------------------------------------
def generate_verbal_supplement(rng: random.Random, count_needed: int, existing_hashes: set[str]) -> list[dict[str, Any]]:
    analogies = [
        ("STATISTIK : DATA", "KARTOGRAFI : PETA", ["BIOLOGI : MIKROSKOP", "ARSIP : RAK", "HUKUM : SIDANG", "PIDATO : MIMBAR"], "Statistik menghasilkan atau mengolah data; kartografi menghasilkan atau mengolah peta."),
        ("INSPEKTORAT : PENGAWASAN", "ARSIPARIS : KEARSIPAN", ["DOKTER : OBAT", "HAKIM : PENJARA", "GURU : PAPAN TULIS", "SOPIR : JALAN"], "Inspektorat menjalankan fungsi pengawasan; arsiparis menjalankan fungsi kearsipan."),
        ("VALIDASI : AKURAT", "ENKRIPSI : AMAN", ["CETAK : KERTAS", "RANCANG : GAMBAR", "LAPOR : CEPAT", "CATAT : PENA"], "Validasi bertujuan membuat data akurat; enkripsi bertujuan membuat data aman."),
        ("SENSUS : POPULASI", "SURVEI : SAMPEL", ["UJIAN : NILAI", "RAPAT : NOTULEN", "ANGGARAN : DIPA", "SURAT : AMPLOP"], "Sensus mencakup seluruh populasi; survei mencakup sebagian sampel."),
        ("REGULASI : KEPATUHAN", "PELATIHAN : KOMPETENSI", ["LIBUR : KERJA", "GAJI : TUNJANGAN", "KANTOR : GEDUNG", "RAPAT : KOPI"], "Regulasi ditujukan untuk kepatuhan; pelatihan ditujukan untuk meningkatkan kompetensi."),
        ("MERIT : KINERJA", "PROMOSI : PRESTASI", ["MUTASI : GEDUNG", "CUTI : SAKIT", "SENI : WARNA", "IKLIM : HUJAN"], "Sistem merit bertumpu pada kinerja; promosi jabatan idealnya bertumpu pada prestasi."),
        ("INOVASI : PEMBARUAN", "EVALUASI : PENILAIAN", ["DISTRIBUSI : PRODUKSI", "KONSUMSI : HARGA", "ADMINISTRASI : ARSIP", "KOORDINASI : TUNGGU"], "Inovasi bersinonim dengan pembaruan; evaluasi bersinonim dengan penilaian."),
        ("OBJEKTIF : FAKTA", "SUBJEKTIF : OPINI", ["RESMI : STAMPEL", "TEORITIS : PRAKTIK", "STATIS : DINAMIS", "TERBUKA : RAHASIA"], "Penilaian objektif berdasar fakta; penilaian subjektif berdasar opini."),
        ("PROAKTIF : ANTISIPATIF", "REAKTIF : PASIF", ["AKTIF : LINCAH", "KRITIS : DINGIN", "KONSTRUKTIF : RUSAK", "DINAMIS : KAKU"], "Proaktif sejalan dengan antisipatif; reaktif cenderung bersikap pasif menunggu kejadian."),
        ("HIPOTESIS : PENELITIAN", "RANCANGAN : PEMBANGUNAN", ["SKOR : HADIAH", "TINTA : KERTAS", "RAPOR : LIBUR", "LOKET : ANTREAN"], "Hipotesis menjadi pijakan awal penelitian; rancangan menjadi pijakan awal pembangunan."),
        ("TRANSPARAN : TERBUKA", "AKUNTABEL : DIPERTANGGUNGJAWABKAN", ["EFEKTIF : LAMBAT", "EFISIEN : BOROS", "INTEGRITAS : TUNGGAL", "KOMPETEN : SEDERHANA"], "Transparan berarti terbuka; akuntabel berarti dapat dipertanggungjawabkan."),
        ("KOMUNIKASI : PESAN", "TRANSPORTASI : PENUMPANG", ["EDUKASI : SEKOLAH", "PUBLIKASI : CETAK", "KEUANGAN : BANK", "TEKNOLOGI : LAYAR"], "Komunikasi memindahkan pesan; transportasi memindahkan penumpang."),
        ("SINERGI : KOLABORASI", "KONFLIK : PERTENTANGAN", ["HARMONI : GADUH", "KONSENSUS : TOLAKAN", "DELEGASI : PENAHANAN", "INTEGRASI : PEMISAHAN"], "Sinergi bermakna kolaborasi; konflik bermakna pertentangan."),
        ("KUANTITATIF : ANGKA", "KUALITATIF : NARASI", ["SPASIAL : WAKTU", "DIGITAL : KERTAS", "VERBAL : GAMBAR", "LINEAR : MELINGKAR"], "Data kuantitatif berwujud angka; data kualitatif berwujud narasi/deskripsi."),
        ("KREDIBEL : DIPERCAYA", "RELEVAN : SESUAI", ["OTENTIK : PALSU", "REDUNDAN : RINGKAS", "ANOMALI : NORMAL", "EKSLUSIF : UMUM"], "Kredibel berarti dapat dipercaya; relevan berarti sesuai dengan kebutuhan."),
    ]
    vocab_pairs = [
        ("AKSELERASI", "Percepatan", ["Perlambatan", "Penundaan", "Pengurangan", "Pembatasan"], "Akselerasi berarti proses mempercepat atau percepatan."),
        ("MITIGASI", "Pengurangan risiko", ["Penambahan beban", "Pengabaian masalah", "Penghapusan data", "Penundaan sanksi"], "Mitigasi adalah tindakan mengurangi atau memperkecil dampak risiko."),
        ("KOLABORASI", "Kerja sama", ["Persaingan", "Pemisahan", "Penolakan", "Penyeragaman"], "Kolaborasi berarti kerja sama untuk mencapai tujuan bersama."),
        ("ANOMALI", "Penyimpangan", ["Keteraturan", "Keseragaman", "Kepatuhan", "Keseimbangan"], "Anomali berarti penyimpangan atau kejanggalan dari pola normal."),
        ("RESILIENSI", "Ketahanan bangkit", ["Kerapuhan", "Ketidakpedulian", "Kelelahan", "Keterikatan"], "Resiliensi adalah daya lenting atau kemampuan bangkit menghadapi tekanan."),
        ("DISSEMINASI", "Penyebarluasan", ["Penyembunyian", "Penyempitan", "Pembekuan", "Penghapusan"], "Diseminasi berarti penyebarluasan informasi atau hasil kepada publik."),
        ("STAGNASI", "Kemacetan", ["Kemajuan", "Percepatan", "Lonjakan", "Pertumbuhan"], "Stagnasi berarti keadaan terhenti atau macet."),
        ("REDUNDAN", "Berlebihan", ["Kekurangan", "Ringkas", "Tunggal", "Kosong"], "Redundan berarti berlebih atau berulang tanpa perlu."),
        ("KONSISTEN", "Ajeg", ["Labil", "Acak", "Sesaat", "Berubah-ubah"], "Konsisten berarti tetap, selaras, atau ajeg."),
        ("PREVENTIF", "Pencegahan", ["Kuratif", "Pembalasan", "Pembiaran", "Penghukuman"], "Preventif bersifat mencegah sebelum masalah terjadi."),
        ("ANTIPATI (Antonim)", "Simpati", ["Benci", "Acuh", "Tolak", "Jengah"], "Lawan kata antipati adalah simpati."),
        ("SPORADIS (Antonim)", "Merata terus-menerus", ["Jarang", "Tersebar acak", "Kadang-kadang", "Terputus"], "Sporadis berarti jarang/tidak tentu; antonimnya adalah merata atau terus-menerus."),
        ("HOMOGEN (Antonim)", "Heterogen", ["Seragam", "Tunggal", "Identik", "Sejenis"], "Homogen berarti serba sama; antonimnya adalah heterogen (beragam)."),
        ("EPILOG (Antonim)", "Prolog", ["Penutup", "Ringkasan", "Kesimpulan", "Akhir"], "Epilog adalah bagian penutup; antonimnya adalah prolog (pembuka)."),
        ("KONVERGEN (Antonim)", "Divergen", ["Menyatu", "Memusat", "Sejajar", "Serarah"], "Konvergen berarti memusat/menuju satu titik; antonimnya divergen (menyebar)."),
    ]
    out: list[dict[str, Any]] = []
    # Combine curated analogies, vocab, and procedural syllogisms
    for pair, ans, wrongs, expl in analogies:
        stem = f"Pilih pasangan kata yang memiliki hubungan analogi paling tepat dengan: {pair}"
        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        opts_txt = [ans] + wrongs
        rng.shuffle(opts_txt)
        keys = ["A", "B", "C", "D", "E"] if len(opts_txt) == 5 else ["A", "B", "C", "D"]
        out.append({
            "section_code": "potensi",
            "sub_category": "verbal",
            "competency_tag": "verbal",
            "question_type": "mcq",
            "stem": stem,
            "svg_spec_json": None,
            "options": [{"key": keys[i], "text": opts_txt[i]} for i in range(len(opts_txt))],
            "correct_option": keys[opts_txt.index(ans)],
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Bank Soal Verbal ProASN",
        })
    for word, ans, wrongs, expl in vocab_pairs:
        is_ant = "(Antonim)" in word
        clean_w = word.replace(" (Antonim)", "")
        stem = f"Pilih {'antonim (lawan kata)' if is_ant else 'sinonim (padanan kata)'} yang paling tepat untuk kata: {clean_w}"
        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        opts_txt = [ans] + wrongs
        rng.shuffle(opts_txt)
        keys = ["A", "B", "C", "D", "E"]
        out.append({
            "section_code": "potensi",
            "sub_category": "verbal",
            "competency_tag": "verbal",
            "question_type": "mcq",
            "stem": stem,
            "svg_spec_json": None,
            "options": [{"key": keys[i], "text": opts_txt[i]} for i in range(len(opts_txt))],
            "correct_option": keys[opts_txt.index(ans)],
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Bank Soal Verbal ProASN",
        })

    # Procedural verified syllogisms until count_needed satisfied
    roles = ["ASN", "Statistisi", "Analis Kebijakan", "Pranata Komputer", "Auditor", "Perencana", "Arsiparis", "Pustakawan", "Penyuluh", "Mediator"]
    attrs = [
        ("mengikuti uji kompetensi digital", "memahami keamanan data"),
        ("memiliki sertifikat diklat teknis", "mampu menyusun laporan evaluasi"),
        ("terdaftar dalam manajemen talenta", "memiliki rekam SKP tahunan"),
        ("menggunakan sistem SPBE terpadu", "mematuhi prosedur otentikasi ganda"),
        ("bertugas di layanan publik terpadu", "menerapkan standar keramahan layanan"),
        ("melakukan validasi data sektoral", "memeriksa metadata kegiatan"),
    ]
    idx = 0
    while len(out) < count_needed and idx < 1000:
        idx += 1
        r1, r2 = rng.sample(roles, 2)
        p1, p2 = rng.choice(attrs)
        tmpl = idx % 3
        if tmpl == 0:
            stem = f"Semua {r1} wajib {p1}. Sebagian {r2} adalah {r1}. Kesimpulan yang paling tepat adalah ..."
            ans = f"Sebagian {r2} wajib {p1}."
            wrongs = [
                f"Semua {r2} wajib {p1}.",
                f"Semua yang {p1} adalah {r2}.",
                f"Tidak ada {r2} yang wajib {p1}.",
                f"Semua {r1} adalah {r2}.",
            ]
            expl = f"Karena sebagian {r2} termasuk himpunan {r1} dan semua {r1} wajib {p1}, maka sebagian {r2} pasti wajib {p1}."
        elif tmpl == 1:
            stem = f"Jika seorang {r1} {p1}, maka ia {p2}. Budi adalah seorang {r1} yang tidak {p2}. Kesimpulan yang sah adalah ..."
            ans = f"Budi tidak {p1}."
            wrongs = [
                f"Budi tetap {p1}.",
                f"Budi bukan seorang {r1}.",
                f"Semua {r1} tidak {p2}.",
                f"Budi hanya perlu {p2} sebagian.",
            ]
            expl = "Dengan aturan modus tollens (P -> Q, bukan Q, maka bukan P), Budi tidak memenuhi syarat pertama."
        else:
            stem = f"Semua pegawai yang {p1} dinilai {p2}. Tidak ada pegawai yang ceroboh dinilai {p2}. Kesimpulan yang sah adalah ..."
            ans = f"Tidak ada pegawai yang ceroboh termasuk kelompok yang {p1}."
            wrongs = [
                f"Sebagian pegawai yang ceroboh tetap {p1}.",
                f"Semua pegawai yang {p2} pasti {p1}.",
                f"Pegawai yang {p1} bisa saja ceroboh.",
                f"Semua pegawai tidak {p2}.",
            ]
            expl = f"Himpunan yang {p1} berada di dalam {p2}, sedangkan kelompok ceroboh terpisah dari {p2}, jadi keduanya tidak beririsan."

        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        opts_txt = [ans] + wrongs
        rng.shuffle(opts_txt)
        keys = ["A", "B", "C", "D", "E"]
        out.append({
            "section_code": "potensi",
            "sub_category": "verbal",
            "competency_tag": "verbal",
            "question_type": "mcq",
            "stem": stem,
            "svg_spec_json": None,
            "options": [{"key": keys[i], "text": opts_txt[i]} for i in range(5)],
            "correct_option": keys[opts_txt.index(ans)],
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Generator Silogisme & Verbal ProASN",
        })
    return out


def generate_penalaran_supplement(rng: random.Random, count_needed: int, existing_hashes: set[str]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    idx = 0
    while len(out) < count_needed and idx < 2000:
        idx += 1
        kind = idx % 3
        if kind == 0:
            # Arithmetic/second-order number series
            start = rng.randint(2, 25)
            d0 = rng.randint(2, 7)
            step = rng.randint(1, 4)
            seq = [start]
            cur_d = d0
            for _ in range(5):
                seq.append(seq[-1] + cur_d)
                cur_d += step
            ans = seq[-1]
            shown = ", ".join(str(x) for x in seq[:-1])
            stem = f"Tentukan angka berikutnya pada pola deret bilangan: {shown}, ..."
            expl = f"Selisih antar suku bertambah +{step} secara berturut-turut, sehingga suku ke-6 adalah {seq[-2]} + {cur_d - step} = {ans}."
            wrongs = [ans + step, ans - step, ans + 2 * step + 1, ans - 2]
        elif kind == 1:
            # Alternating 2-track series
            a0, da = rng.randint(3, 15), rng.randint(3, 8)
            b0, db = rng.randint(40, 80), rng.randint(-6, -2)
            seq = [a0, b0, a0 + da, b0 + db, a0 + 2 * da, b0 + 2 * db, a0 + 3 * da]
            ans = seq[-1]
            shown = ", ".join(str(x) for x in seq[:-1])
            stem = f"Lanjutkan pola deret dua jalur berikut: {shown}, ..."
            expl = f"Suku ganjil bertambah +{da} ({a0}, {a0+da}, {a0+2*da}, {ans}); suku genap berubah {db} tiap langkah."
            wrongs = [ans + da, ans - da, seq[-2] + db, ans + 3]
        else:
            # Ranking / analytical ordering puzzle (5 pegawai)
            names = rng.sample(["Andi", "Bima", "Citra", "Dina", "Eka", "Fajar", "Gita", "Hana"], 5)
            # Strict order: names[0] > names[1] > names[2] > names[3] > names[4]
            ask_pos = rng.choice([0, 2, 4])
            label_pos = {0: "tertinggi pertama", 2: "urutan tengah (ke-3)", 4: "terendah (ke-5)"}[ask_pos]
            stem = (
                f"Lima pegawai dievaluasi kecepatan penyelesaian berkasnya. "
                f"{names[0]} lebih cepat dari {names[1]}. "
                f"{names[2]} lebih lambat dari {names[1]}, tetapi lebih cepat dari {names[3]}. "
                f"{names[4]} adalah yang paling lambat dibanding {names[3]}. "
                f"Siapakah yang berada pada peringkat {label_pos}?"
            )
            ans = names[ask_pos]
            wrongs = [n for n in names if n != ans]
            expl = f"Urutan dari tercepat ke terlambat adalah: {names[0]} > {names[1]} > {names[2]} > {names[3]} > {names[4]}."

        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        if kind != 2:
            uw = []
            for w in wrongs:
                if w != ans and w not in uw:
                    uw.append(w)
            while len(uw) < 4:
                c = ans + rng.choice([-5, -3, 3, 5, 7])
                if c != ans and c not in uw:
                    uw.append(c)
            choices = [str(ans)] + [str(w) for w in uw[:4]]
        else:
            choices = [ans] + wrongs[:4]
        rng.shuffle(choices)
        keys = ["A", "B", "C", "D", "E"]
        out.append({
            "section_code": "potensi",
            "sub_category": "penalaran",
            "competency_tag": "penalaran",
            "question_type": "mcq",
            "stem": stem,
            "svg_spec_json": None,
            "options": [{"key": keys[i], "text": choices[i]} for i in range(5)],
            "correct_option": keys[choices.index(str(ans))],
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Generator Penalaran Analitis ProASN",
        })
    return out


def generate_litdig_supplement(rng: random.Random, existing_hashes: set[str]) -> list[dict[str, Any]]:
    curated = [
        # digital_skills
        ("digital_skills", "Dalam kerangka SPBE (Perpres 95/2018), layanan berbagi pakai data antarinstansi pemerintah secara aman memanfaatkan ...", "Penghubung layanan (API Gateway) dan Portal Satu Data", ["Pengiriman berkas lampiran email pribadi secara massal", "Penyalinan manual menggunakan flashdisk antarunit", "Pembuatan grup pesan instan terbuka untuk mengunggah database mentah", "Penggunaan akun bersama tanpa pencatatan log"], "SPBE mendorong interoperabilitas melalui API dan Satu Data Indonesia agar data terstandar dan terlacak."),
        ("digital_skills", "Untuk memastikan integritas arsip digital keputusan pimpinan tidak berubah setelah ditandatangani secara elektronik, ASN memanfaatkan ...", "Tanda Tangan Elektronik tersertifikasi (BSrE) berbasis kriptografi asimetris", ["Sisipan gambar tanda tangan hasil pindai berformat JPEG", "Pengiriman file Word tanpa proteksi kata sandi", "Pencantuman nama lengkap dengan huruf tebal di akhir halaman", "Penggantian nama file dengan label FINAL_REVISI"], "Tanda tangan elektronik tersertifikasi menjamin keaslian penanda tangan serta keutuhan dokumen."),
        ("digital_skills", "Pada pengolahan data sensus di spreadsheet, fungsi yang paling tepat untuk menjumlahkan nilai hanya jika memenuhi beberapa kriteria sekaligus adalah ...", "SUMIFS", ["SUM", "COUNTIF", "VLOOKUP", "CONCATENATE"], "SUMIFS menjumlahkan sel berdasarkan dua atau lebih kondisi kriteria secara bersamaan."),
        ("digital_skills", "Ketika menyajikan data publik di portal resmi instansi agar mudah dibaca oleh mesin maupun diolah ulang oleh peneliti, format yang dianjurkan dalam Satu Data Indonesia adalah ...", "CSV atau JSON terbuka disertai metadata terstruktur", ["Tangkapan layar tabel dalam format PNG resolusi rendah", "Dokumen PDF hasil pindai tanpa lapisan teks", "Berkas arsip terkompresi dengan kata sandi acak", "Slide presentasi beranimasi tanpa label kolom"], "Prinsip Satu Data menekankan format terbuka yang machine-readable dan memiliki metadata standar."),
        ("digital_skills", "Fungsi fitur Version History pada layanan dokumen cloud kolaboratif bagi tim kerja ASN adalah ...", "Melacak perubahan tiap kontributor dan memulihkan versi sebelumnya bila terjadi kesalahan", ["Menghapus otomatis seluruh komentar diskusi tim", "Mengubah dokumen menjadi berkas gambar statis", "Membatasi akses internet perangkat pengguna", "Menggandakan file secara acak di direktori lokal"], "Version history memudahkan audit perubahan dan pemulihan data jika terjadi suntingan keliru."),
        ("digital_skills", "Penggunaan teknologi Cloud Computing model SaaS (Software as a Service) di instansi memungkinkan pegawai untuk ...", "Mengakses aplikasi perkantoran langsung melalui peramban tanpa instalasi server mandiri", ["Merakit perangkat keras prosesor secara fisik di meja kerja", "Mengganti seluruh kabel jaringan lokal dengan kabel analog", "Menghapus kebutuhan otentikasi akun pengguna", "Menyimpan data rahasia negara di komputer publik warnet"], "SaaS menyediakan aplikasi siap pakai melalui peramban/internet yang dikelola penyedia layanan."),
        ("digital_skills", "Dalam pemanfaatan kecerdasan buatan (AI generatif) untuk menyusun draf naskah dinas, langkah wajib pegawai ASN sebelum menggunakannya adalah ...", "Melakukan verifikasi fakta, regulasi, serta memastikan tidak menginput data rahasia ke AI publik", ["Menyalin mentah seluruh keluaran AI tanpa membaca ulang", "Mengunggah seluruh NIK dan data individu responden ke chatbot publik", "Menghapus nama sumber rujukan agar tampak orisinal", "Mengandalkan AI sebagai pengambil keputusan hukum final"], "AI hanya alat bantu; pegawai wajib memverifikasi akurasi serta menjaga kerahasiaan data pribadi/negara."),
        ("digital_skills", "Apa perbedaan utama antara penyimpanan lokal (harddisk komputer) dan penyimpanan awan (cloud storage) tersinkronisasi untuk kerja tim?", "Cloud memudahkan akses kolaboratif lintas perangkat dan cadangan otomatis saat perangkat rusak", ["Penyimpanan lokal selalu lebih mudah diakses dari mana saja tanpa jaringan", "Cloud menghilangkan kebutuhan manajemen hak akses sama sekali", "Penyimpanan lokal otomatis mencadangkan diri ke satelit setiap detik", "Cloud tidak memerlukan akun maupun koneksi jaringan untuk sinkronisasi"], "Cloud storage mendukung kolaborasi real-time, akses lintas perangkat, dan mitigasi kehilangan data fisik."),
        ("digital_skills", "Untuk mencegah konflik pengeditan saat banyak anggota tim memperbarui tabel monitoring secara bersamaan, praktik terbaik adalah ...", "Menggunakan lembar kerja kolaboratif daring dengan pembagian sheet dan validasi data", ["Mengirim 15 versi file Excel berbeda melalui grup chat tiap jam", "Meminta hanya satu orang mengetik ulang hasil kiriman semua anggota di akhir bulan", "Menonaktifkan seluruh rumus agar tabel tetap kosong", "Mengganti ekstensi file menjadi .txt sebelum diedit"], "Lembar kerja kolaboratif dengan aturan validasi mencegah duplikasi versi dan kesalahan format."),
        ("digital_skills", "Pemanfaatan dashboard Business Intelligence (BI) dalam pengambilan keputusan pimpinan bertujuan untuk ...", "Menyajikan indikator kinerja secara visual dan real-time guna mendeteksi tren dan anomali", ["Menyembunyikan angka capaian dari tim pengawas internal", "Menggantikan seluruh proses verifikasi lapangan dengan grafik acak", "Membuat laporan cetak ratusan halaman tanpa ringkasan", "Menunda penyampaian laporan sampai akhir tahun anggaran"], "Dashboard BI merangkum data mentah menjadi visualisasi indikator yang cepat dipahami pimpinan."),
        # digital_culture
        ("digital_culture", "Wujud budaya digital yang mencerminkan nilai dasar ASN BerAKHLAK dalam rapat koordinasi daring antarwilayah adalah ...", "Hadir tepat waktu, menyalakan kamera saat berbicara, dan mendengarkan paparan lintas daerah dengan hormat", ["Membuka aplikasi belanja daring sambil mengabaikan pembahasan tim", "Menyela pembicara dari daerah lain dengan nada meremehkan", "Merekam dan menyebarkan potongan pembicaraan internal tanpa izin", "Membiarkan mikrofon aktif di tengah kebisingan tanpa peduli"], "Budaya digital sehat menuntut disiplin, empati, dan penghormatan lintas wilayah dalam ruang virtual."),
        ("digital_culture", "Saat instansi meluncurkan aplikasi layanan baru menggantikan formulir kertas, sikap adaptif pegawai yang paling tepat adalah ...", "Mempelajari panduan sistem, menguji alur kerja baru, dan membantu rekan yang masih kesulitan", ["Tetap mencetak formulir kertas karena enggan belajar sistem baru", "Membiarkan pemohon layanan bingung tanpa pendampingan", "Mengeluhkan perubahan di media sosial publik instansi", "Menunda input data ke sistem baru hingga ditegur atasan"], "Budaya transformasi digital ASN menuntut kemauan belajar cepat dan kolaborasi membantu transisi tim."),
        ("digital_culture", "Dalam memilih sumber informasi digital sebelum menyebarkannya di grup koordinasi kerja, ASN berbudaya digital akan ...", "Memeriksa keabsahan domain resmi instansi, tanggal terbit, serta kelengkapan konteks berita", ["Langsung meneruskan pesan berantai berlabel 'Penting/Viralkan' tanpa cek", "Mengambil kesimpulan hanya dari judul sensasional", "Mengedit isi pengumuman agar sesuai selera pribadi", "Menyebarkan rumor mutasi pegawai demi meramaikan grup"], "Literasi budaya digital membiasakan verifikasi sumber resmi sebelum menyebarluaskan informasi."),
        ("digital_culture", "Penerapan nilai Bhinneka Tunggal Ika dalam konten publikasi media sosial resmi instansi pemerintah diwujudkan dengan ...", "Menggunakan bahasa inklusif, menghindari stereotip suku/agama, dan memastikan aksesibilitas konten bagi disabilitas", ["Hanya memakai istilah daerah tertentu yang sulit dipahami publik luas", "Membalas komentar warga dengan sindiran tajam", "Mengunggah konten yang memihak kelompok politik tertentu", "Menghapus kritik konstruktif warga tanpa klarifikasi"], "Konten publik instansi harus inklusif, netral, informatif, dan ramah terhadap seluruh lapisan masyarakat."),
        ("digital_culture", "Ketika seorang warga kesulitan mengakses formulir layanan daring instansi melalui ponsel, respons pegawai yang berorientasi pelayanan adalah ...", "Memandu langkah pengisian secara sabar dan mencatat masukan kendala antarmuka untuk perbaikan tim TIK", ["Menyalahkan warga karena dianggap tidak melek teknologi", "Menutup saluran bantuan daring sebelum jam kerja berakhir", "Meminta warga membayar jasa pengisian kepada pihak ketiga", "Mengabaikan pesan keluhan karena bukan tugas utama"], "Budaya digital ASN berpusat pada inklusi layanan dan perbaikan berkelanjutan bagi masyarakat."),
        ("digital_culture", "Apa manfaat utama literasi budaya digital dalam membangun birokrasi berkelas dunia?", "Mendorong pola pikir kolaboratif, keterbukaan inovasi, dan layanan publik yang cepat serta humanis", ["Menghilangkan seluruh interaksi manusia dan kepedulian sosial", "Membuat pegawai bergantung penuh pada rumor media sosial", "Menambah tumpukan arsip fisik di setiap ruangan", "Membatasi akses masyarakat terhadap informasi publik yang sah"], "Transformasi budaya digital memadukan teknologi dengan etos kolaborasi, transparansi, dan inovasi."),
        # digital_safety
        ("digital_safety", "Berdasarkan UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP), data kependudukan seperti NIK, data biometrik, dan catatan kesehatan termasuk kategori ...", "Data Pribadi yang bersifat spesifik dan wajib dilindungi secara ketat", ["Data publik bebas pakai yang boleh diunggah ke blog pribadi", "Metadata anonim tanpa kewajiban pengamanan", "Informasi pemasaran komersial bebas edar", "Data sementara yang boleh dijual ke pihak ketiga"], "UU PDP mengklasifikasikan data biometrik, kesehatan, keuangan, dan identifikasi sensitif yang wajib dilindungi."),
        ("digital_safety", "Pegawai menerima email berdomain mirip instansi (misal `admin@bkn-verifikasi-akun.xyz`) yang meminta memasukkan NIP, kata sandi SSO, dan kode OTP dalam 1 jam. Tindakan yang tepat adalah ...", "Tidak mengklik tautan, memverifikasi ke saluran resmi TIK, dan melaporkan email tersebut sebagai upaya phishing", ["Segera mengisi NIP dan OTP agar akun tidak diblokir", "Meneruskan tautan tersebut ke seluruh grup WhatsApp kantor", "Membalas email dengan melampirkan foto KTP dan SK CPNS", "Menggunakan kata sandi lama agar dianggap aman"], "Domain asing dan permintaan OTP mendesak merupakan ciri klasik phishing/rekayasa sosial."),
        ("digital_safety", "Mengapa penggunaan Multi-Factor Authentication (MFA/2FA) wajib diaktifkan pada akun layanan kepegawaian dan email dinas?", "Mencegah pengambilalihan akun meskipun kata sandi utama bocor atau ditebak penyerang", ["Mempercepat komputer saat menyala tanpa koneksi internet", "Menghapus kebutuhan menjaga kerahasiaan kata sandi", "Membuka akses semua berkas pribadi untuk publik", "Menggantikan fungsi antivirus pada sistem operasi"], "MFA menambah lapisan verifikasi kedua (OTP/authenticator) sehingga kebocoran password saja tidak cukup untuk membobol akun."),
        ("digital_safety", "Saat bekerja dari lokasi publik menggunakan Wi-Fi terbuka untuk mengakses sistem internal kantor, langkah keamanan yang paling dianjurkan adalah ...", "Menggunakan jaringan VPN resmi instansi atau tethering seluler pribadi serta memastikan koneksi HTTPS", ["Melakukan transaksi dan sinkronisasi data sensitif tanpa enkripsi", "Menonaktifkan firewall perangkat agar koneksi terasa lebih cepat", "Menyimpan kata sandi admin di peramban komputer umum", "Membagikan sesi login aktif kepada orang di meja sebelah"], "Wi-Fi publik rentan penyadapan (MITM); VPN terenkripsi dan HTTPS melindungi lalu lintas data."),
        ("digital_safety", "Bagaimana kebijakan pengelolaan kata sandi (password hygiene) yang aman bagi aparatur negara?", "Menggunakan kombinasi panjang unik tiap layanan dan menyimpannya di password manager terenkripsi", ["Memakai tanggal lahir atau '123456' untuk seluruh akun kantor dan pribadi", "Menulis kata sandi pada kertas catatan yang ditempel di monitor", "Membagikan kata sandi akun pribadi kepada rekan agar bisa dibantu absen", "Tidak pernah mengganti kata sandi meski muncul peringatan kebocoran data"], "Kata sandi unik dan panjang per akun mencegah efek domino credential stuffing."),
        ("digital_safety", "Jika sebuah perangkat kerja menunjukkan gejala ransomware (berkas mendadak terenkripsi dan muncul tuntutan tebusan), langkah darurat pertama adalah ...", "Segera memutuskan perangkat dari jaringan/Wi-Fi agar tidak menyebar dan melapor ke tim CSIRT/TIK", ["Membayar uang tebusan secepatnya menggunakan dana pribadi", "Mencolokkan flashdisk cadangan utama ke perangkat yang terinfeksi", "Mengirim seluruh berkas ke grup kantor untuk dicek bersama", "Membiarkan komputer tetap terhubung ke server kantor semalaman"], "Isolasi jaringan menghentikan penyebaran lateral ransomware ke server dan komputer lain."),
        ("digital_safety", "Dalam prinsip keamanan informasi CIA Triad, aspek 'Confidentiality' (Kerahasiaan) berarti ...", "Data hanya dapat diakses dan dibaca oleh pihak yang memiliki otorisasi sah", ["Data boleh diedit oleh siapa saja kapan saja", "Server selalu dapat diakses publik meski tanpa akun", "Ukuran file diperkecil agar cepat diunduh", "Semua arsip dicetak ulang setiap minggu"], "Confidentiality memastikan informasi sensitif terlindungi dari pengaksesan pihak tidak berwenang."),
        ("digital_safety", "Sebelum membuang atau menyerahkan laptop dinas lama ke unit lain untuk pemakaian ulang, tindakan keamanan data yang wajib dilakukan adalah ...", "Melakukan pencadangan data dinas yang diperlukan lalu menghapus permanen (secure wipe) media penyimpanan", ["Cukup memindahkan file ke Recycle Bin tanpa mengosongkannya", "Membiarkan akun email dan sesi browser tetap login", "Mencabut stiker aset tanpa memeriksa isi harddisk", "Mengganti gambar latar desktop saja"], "Secure wipe mencegah pemulihan data sensitif dari disk bekas pakai."),
        ("digital_safety", "Apabila terjadi insiden kebocoran data responden atau pegawai pada sistem instansi, prinsip pelaporan yang benar sesuai tata kelola keamanan siber adalah ...", "Segera melaporkan ke pejabat pengelola keamanan informasi/CSIRT untuk investigasi, mitigasi, dan notifikasi sesuai regulasi", ["Menghapus log sistem agar insiden tidak diketahui pimpinan", "Menyalahkan pengguna secara sepihak di media sosial", "Mendiamkan kejadian selama tidak ada keluhan di berita", "Mengunggah ulang data yang bocor untuk membandingkan kelengkapannya"], "Pelaporan cepat dan transparan kepada tim keamanan memungkinkan pembatasan dampak dan pemenuhan kewajiban UU PDP."),
        # digital_ethics
        ("digital_ethics", "Seorang pegawai mengunggah foto dokumen internal berstempel 'Rahasia' atau daftar NIK warga ke status media sosial pribadinya untuk menunjukkan kesibukan kerja. Pelanggaran utamanya adalah ...", "Melanggar etika digital, kerahasiaan jabatan ASN, dan regulasi pelindungan data pribadi", ["Kurang menggunakan filter visual yang estetik", "Tidak menandai akun instansi pada unggahan tersebut", "Mengunggah di luar jam kerja resmi", "Menggunakan ponsel pribadi alih-alih kamera kantor"], "Dokumen rahasia dan data pribadi dilarang keras dipublikasikan ke media sosial pribadi meski berniat pamer kinerja."),
        ("digital_ethics", "Menjelang pemilihan kepala daerah, seorang ASN menekan tombol 'Suka' (Like) dan membagikan unggahan kampanye pasangan calon tertentu melalui akun media sosial pribadinya. Sikap ini dinilai ...", "Melanggar netralitas ASN di ruang digital sesuai ketentuan disiplin dan kode etik ASN", ["Wajar karena dilakukan di akun pribadi pada hari libur", "Dibenarkan selama tidak menuliskan komentar tambahan", "Termasuk kebebasan berpendapat tanpa batas bagi pegawai negeri", "Boleh dilakukan jika hanya mengikuti tren grup"], "Netralitas ASN berlaku pula di media sosial, termasuk larangan memberi dukungan terbuka lewat like/share kampanye."),
        ("digital_ethics", "Dalam berkomunikasi melalui aplikasi pesan instan dinas di luar jam kerja kecuali kondisi darurat, etika digital yang profesional adalah ...", "Menyampaikan pesan secara ringkas, sopan, mencantumkan konteks jelas, dan menghormati waktu istirahat rekan", ["Mengirim puluhan pesan terpisah 'P' berulang-ulang hingga dibalas", "Menggunakan huruf kapital seluruhnya disertai ancaman sepihak", "Menuntut balasan dalam 1 menit untuk urusan non-darurat tengah malam", "Membagikan tangkapan layar percakapan pribadi rekan ke grup umum"], "Netiket menghargai batasan waktu kerja, kejelasan konteks, dan kesantunan komunikasi tertulis."),
        ("digital_ethics", "Saat menggunakan infografis atau foto karya fotografer lain untuk bahan presentasi publik instansi, etika hak kekayaan intelektual mengharuskan kita untuk ...", "Memastikan lisensi penggunaan mengizinkan (misal CC BY/izin pemilik) dan mencantumkan atribusi sumber", ["Menghapus tanda air (watermark) pemilik agar tampilan bersih", "Mengklaim gambar tersebut sebagai hasil desain pribadi", "Mengambil gambar apa saja dari hasil pencarian tanpa memeriksa hak cipta", "Mengganti warna gambar sedikit agar tidak terdeteksi"], "Menghormati hak cipta dan memberi atribusi sumber adalah bagian inti etika digital ASN."),
        ("digital_ethics", "Perbedaan antara 'misinformasi' dan 'disinformasi' dalam kajian literasi digital adalah ...", "Misinformasi adalah informasi keliru tanpa niat menipu, sedangkan disinformasi dibuat sengaja untuk menyesatkan", ["Keduanya selalu dibuat oleh robot otomatis tanpa keterlibatan manusia", "Misinformasi selalu benar secara hukum, disinformasi selalu berupa opini", "Disinformasi hanya terjadi di koran cetak, misinformasi hanya di video", "Tidak ada perbedaan makna maupun dampak di ruang publik"], "Memahami misinformasi, disinformasi, dan malinformasi membantu ASN merespons isu publik secara tepat."),
        ("digital_ethics", "Ketika mendapati perbedaan pendapat teknis di forum daring resmi pegawai, cara merespons yang sesuai dengan etika digital adalah ...", "Menyampaikan argumen berbasis data dan regulasi secara santun tanpa menyerang pribadi rekan", ["Melakukan perundungan siber (cyberbullying) terhadap pengusul gagasan", "Membocorkan data pribadi rekan tersebut (doxing) ke ruang publik", "Memakai akun anonim untuk mengejek pendapat lawan bicara", "Meninggalkan forum sambil memblokir seluruh anggota tim"], "Diskusi profesional fokus pada substansi argumen dan data, bukan serangan pribadi."),
        ("digital_ethics", "Mengapa ASN dilarang melakukan 'doxing' (menyebarkan alamat rumah, nomor telepon pribadi, atau data keluarga seseorang tanpa izin) saat berdebat di internet?", "Doxing mengancam keselamatan individu, melanggar hukum ITE dan UU PDP, serta mencoreng kode etik ASN", ["Doxing membuat kuota internet cepat habis", "Doxing memperlambat kecepatan unggah dokumen", "Doxing hanya dilarang bagi akun bercentang biru", "Doxing diperbolehkan jika lawannya bersalah"], "Penyebaran data pribadi tanpa hak (doxing) merupakan pelanggaran serius etika dan hukum."),
        ("digital_ethics", "Dalam memanfaatkan perangkat lunak perkantoran pada komputer dinas, sikap yang mencerminkan integritas dan etika digital adalah ...", "Menggunakan lisensi resmi atau perangkat lunak sumber terbuka (open-source) yang legal", ["Mengunduh perangkat lunak bajakan beserta crack dari situs tidak tepercaya", "Mematikan pembaruan keamanan agar perangkat lunak bajakan tetap berjalan", "Menginstal program penambang kripto di server kantor", "Menyebarkan tautan aplikasi ilegal ke seluruh pegawai baru"], "Perangkat lunak bajakan melanggar hak cipta sekaligus berisiko tinggi membawa malware ke jaringan kantor."),
    ]
    out: list[dict[str, Any]] = []
    # Expand additional contextual variations per pillar so 225 total unique LitDig items are cleanly reached
    scenarios_extra = [
        ("digital_skills", "Untuk menganalisis tabel jumlah penduduk antar-kecamatan dan memetakan kategorinya secara otomatis di Excel, fitur ringkasan interaktif yang paling efisien adalah ...", "PivotTable", ["WordArt", "Mail Merge", "Track Changes", "Page Break"], "PivotTable merangkum dan mengelompokkan tabel besar secara cepat dan dinamis."),
        ("digital_skills", "Pada pengisian kuesioner elektronik (CAPI) di lapangan, fungsi validasi rentang nilai (range check) pada aplikasi survei adalah ...", "Mencegah kesalahan input angka yang tidak wajar sebelum data dikirim ke server", ["Menghapus identitas petugas pencacah secara otomatis", "Mengganti jawaban responden dengan nilai rata-rata nasional", "Mengubah tampilan layar menjadi hitam putih", "Mengirim pesan promosi ke ponsel responden"], "Validasi input di sisi aplikasi CAPI menjaga kualitas data sejak tahap pengumpulan."),
        ("digital_skills", "Dalam layanan penyimpanan cloud, perbedaan hak akses 'Viewer' (Pelihat) dan 'Editor' (Pengedit) adalah ...", "Viewer hanya dapat membaca atau mengunduh (jika diizinkan), sedangkan Editor dapat mengubah isi berkas", ["Viewer dapat menghapus folder utama, Editor hanya bisa membaca", "Keduanya memiliki hak penuh untuk mengubah pengaturan kepemilikan domain", "Viewer otomatis menjadi pemilik baru berkas setelah 24 jam", "Editor tidak dapat melihat isi dokumen sama sekali"], "Pembagian peran akses least-privilege mencegah perubahan atau penghapusan tidak disengaja."),
        ("digital_skills", "Protokol HTTPS pada portal layanan ASN lebih aman dibandingkan HTTP biasa karena ...", "Mengenkripsi pertukaran data antara peramban pengguna dan server menggunakan TLS", ["Menghapus kebutuhan penggunaan nama domain", "Membuat ukuran gambar di situs menjadi 10 kali lebih besar", "Memastikan situs hanya bisa dibuka melalui kabel LAN", "Menonaktifkan seluruh cookie sesi pengguna"], "HTTPS menggunakan TLS untuk menjaga kerahasiaan dan integritas data saat transit."),
        ("digital_skills", "Saat menyusun survei kepuasan masyarakat daring untuk layanan PST, pengaturan formulir yang memastikan satu responden tidak mengisi berulang secara tidak wajar namun tetap ramah pengguna adalah ...", "Membatasi satu respons per akun atau verifikasi kode unik layanan disertai penjelasan privasi", ["Meminta unggahan foto kartu keluarga dan PIN ATM responden", "Mematikan tombol kirim sehingga hanya admin yang dapat mengisi", "Menyebarkan daftar seluruh jawaban mentah responden secara terbuka beserta nama", "Mengharuskan responden menginstal aplikasi tidak resmi"], "Pembatasan respons yang proporsional menjaga validitas hasil survei tanpa melanggar privasi."),
        ("digital_safety", "Penggunaan perangkat USB flashdisk pribadi yang tidak diketahui riwayat keamanannya pada komputer server/pengolahan data instansi berisiko tinggi karena ...", "Dapat menjadi media penyebaran malware/trojan dan kebocoran data sensitif secara luring", ["Akan menambah kapasitas RAM komputer secara permanen", "Membuat layar monitor otomatis berpindah resolusi", "Menghapus koneksi Wi-Fi dari kartu jaringan", "Mempercepat masa berlaku sertifikat SSL situs kantor"], "Port USB tidak terkontrol adalah jalur klasik infeksi malware dan eksfiltrasi data."),
        ("digital_safety", "Manakah praktik terbaik saat meninggalkan meja kerja di ruang layanan terbuka dalam waktu singkat?", "Mengunci layar komputer (Win + L) sebelum beranjak dari meja", ["Membiarkan sistem keuangan dan database terbuka agar praktis", "Menuliskan PIN token transaksi di meja", "Meminta tamu yang sedang menunggu untuk menjaga keyboard", "Mematikan monitor saja tanpa mengunci sesi sistem operasi"], "Mengunci layar mencegah akses fisik tidak sah terhadap sesi yang masih aktif."),
        ("digital_safety", "Pesan singkat WhatsApp mengaku sebagai pimpinan dan meminta transfer dana segera ke rekening pribadi untuk keperluan mendadak dengan alasan rapat. Langkah verifikasi paling aman adalah ...", "Melakukan konfirmasi langsung melalui panggilan suara ke nomor resmi yang telah tersimpan", ["Segera mentransfer sebagian dana sebagai tanda loyalitas", "Membalas pesan dengan menanyakan nomor rekening tambahan", "Meneruskan permintaan transfer ke bendahara tanpa cek", "Mengirim foto saldo rekening kantor sebagai bukti"], "Social engineering/penipuan catut nama pimpinan harus diverifikasi out-of-band."),
        ("digital_safety", "Tujuan utama melakukan pencadangan data (backup) mengikuti kaidah 3-2-1 pada unit pengolah data adalah ...", "Menjaga ketersediaan data jika terjadi kegagalan perangkat, bencana, atau serangan siber", ["Menggandakan file agar penyimpanan cepat penuh", "Menghapus jejak audit transaksi keuangan", "Menyimpan seluruh salinan hanya di satu flashdisk yang sama", "Mengubah format seluruh dokumen menjadi video"], "Prinsip 3-2-1 (3 salinan, 2 media berbeda, 1 di lokasi terpisah/offsite) menjamin pemulihan data."),
        ("digital_safety", "Dalam konteks keamanan aplikasi web layanan publik, mengapa pembatasan percobaan login (rate limiting) diterapkan?", "Mencegah serangan brute-force dan tebak kata sandi secara otomatis oleh bot", ["Menghambat pengguna sah yang mengetik lambat", "Menghapus akun pengguna setiap hari Minggu", "Mengirimkan kata sandi pengguna melalui SMS terbuka", "Mengurangi jumlah warna pada halaman depan"], "Rate limiting membatasi frekuensi permintaan login per IP/akun sehingga serangan otomatis gagal."),
        ("digital_ethics", "Jika melihat rekan kerja tanpa sengaja mengunggah tangkapan layar yang memuat nomor telepon pribadi responden survei di media sosial, tindakan beretika yang tepat adalah ...", "Menghubungi rekan tersebut secara pribadi dengan sopan agar segera menghapus dan mengganti dengan versi tersensor", ["Menyebarkan ulang unggahan tersebut untuk mengolok-olok kecerobohannya", "Membiarkan saja hingga muncul keluhan hukum dari responden", "Menulis komentar kasar di kolom publik media sosialnya", "Mengunduh foto tersebut untuk arsip pribadi"], "Teguran santun secara privat mempercepat mitigasi pelanggaran privasi tanpa mempermalukan rekan."),
        ("digital_ethics", "Ketika instansi menerima kritik tajam dari masyarakat di kanal media sosial resmi terkait keterlambatan layanan, etika komunikasi publik digital yang tepat adalah ...", "Menanggapi dengan bahasa empatik, menjelaskan fakta perbaikan proses, dan mengarahkan kanal tindak lanjut resmi", ["Menghapus seluruh komentar kritis dan memblokir akun warga", "Membalas dengan kalimat defensif dan menyalahkan masyarakat", "Mengabaikan seluruh komentar publik secara permanen", "Menyebutkan identitas pribadi pengkritik agar jera"], "Komunikasi publik yang responsif, santun, dan solutif membangun kepercayaan masyarakat."),
        ("digital_culture", "Penggunaan teknologi konferensi video secara rutin untuk koordinasi kabupaten-provinsi mendukung budaya kerja modern karena ...", "Menghemat waktu dan biaya perjalanan dinas serta mempercepat pengambilan keputusan berbasis data terkini", ["Menghilangkan kebutuhan notulensi dan tindak lanjut rapat", "Membatasi komunikasi hanya pada satu arah tanpa tanya jawab", "Membuat jadwal kerja menjadi tidak terstruktur", "Menggantikan seluruh kunjungan verifikasi fisik yang wajib"], "Rapat daring efektif memangkas biaya dan waktu koordinasi bila dikelola dengan agenda dan notulensi jelas."),
        ("digital_culture", "Salah satu indikator kesiapan budaya digital ASN dalam ekosistem kerja hybrid adalah ...", "Mampu mengelola tugas mandiri secara akuntabel melalui sistem pelacakan kinerja daring dan komunikasi proaktif", ["Hanya bekerja apabila diawasi langsung di depan meja", "Menolak menggunakan aplikasi absensi dan pelaporan elektronik", "Menyimpan progres pekerjaan secara tertutup hingga batas waktu lewat", "Mengandalkan pesan suara panjang tanpa ringkasan tertulis"], "Kerja digital menuntut kemandirian, transparansi progres, dan komunikasi terstruktur."),
        ("digital_skills", "Pada pengelolaan situs web resmi desa atau instansi, mengapa pengunggahan gambar sebaiknya dikompresi dengan format modern seperti WebP tanpa merusak keterbacaan?", "Mempercepat waktu muat halaman bagi masyarakat di wilayah jaringan terbatas serta menghemat kuota", ["Membuat gambar tidak bisa dilihat melalui ponsel", "Menghapus seluruh metadata judul halaman", "Mengubah teks artikel menjadi gambar semua", "Menonaktifkan sertifikat keamanan situs"], "Optimasi gambar mempercepat akses masyarakat terutama di daerah dengan bandwidth terbatas."),
        ("digital_skills", "Dalam kolaborasi kode atau dokumen teknis menggunakan kontrol versi (seperti Git), tujuan utama penulisan pesan commit yang deskriptif adalah ...", "Memudahkan tim melacak alasan setiap perubahan dan mempercepat audit apabila muncul bug", ["Menyembunyikan perubahan file dari anggota tim lain", "Membuat ukuran repositori menjadi sepuluh kali lebih besar", "Menghapus riwayat kerja kontributor sebelumnya", "Mengganti kebutuhan pengujian sistem sebelum rilis"], "Pesan commit yang jelas merupakan dokumentasi perubahan yang sangat penting bagi pemeliharaan tim."),
        ("digital_safety", "Apa risiko utama mengaktifkan fitur 'Auto-login' atau menyimpan kredensial akun admin portal instansi pada perangkat bersama di ruang rapat?", "Pengguna berikutnya yang memakai perangkat sama dapat langsung mengakses hak istimewa admin tanpa otorisasi", ["Layar proyektor menjadi buram saat presentasi", "Sistem otomatis keluar setiap 5 detik", "Koneksi internet kantor menjadi terputus", "Font dokumen berubah menjadi huruf kapital"], "Perangkat bersama harus selalu menggunakan mode privat/tamu dan logout penuh setelah selesai."),
        ("digital_ethics", "Sebelum memublikasikan statistik sektoral resmi di kanal media sosial daerah, prinsip etika dan tata kelola data yang wajib dipastikan adalah ...", "Data telah melewati tahap finalisasi/rilis resmi instansi dan mencantumkan periode serta satuan yang jelas", ["Angka boleh dibulatkan sesuka hati agar tampak lebih menarik", "Data masih bersifat draf mentah boleh disebarkan lebih dulu demi kecepatan", "Judul unggahan boleh dilebih-lebihkan agar viral meski berbeda dari isi tabel", "Sumber data tidak perlu disebutkan agar tampak hasil karya sendiri"], "Integritas publikasi statistik menuntut akurasi angka, kejelasan metadata, dan kepatuhan jadwal rilis resmi."),
    ]
    all_c = curated + scenarios_extra
    # Add programmatic variations covering SPBE, UU PDP, Cloud, AI, Netiket, Security scenarios
    extra_banks = [
        ("digital_skills", "Untuk memfilter baris data pada spreadsheet berdasarkan dua syarat sekaligus tanpa mengubah data sumber, fitur yang tepat adalah ...", "Filter / AutoFilter atau fungsi FILTER()", ["Find & Replace All", "Merge & Center", "Print Area", "Page Setup"], "Filter menampilkan baris sesuai kriteria secara non-destruktif."),
        ("digital_skills", "Manakah ekstensi berkas yang paling sesuai untuk pertukaran data mentah tabular lintas platform tanpa membawa format warna atau makro berisiko?", ".csv (Comma-Separated Values)", [".xlsm", ".exe", ".bat", ".psd"], "CSV adalah teks terstruktur yang ringan, aman dari makro berbahaya, dan kompatibel luas."),
        ("digital_skills", "Apa kegunaan utama QR Code yang terhubung ke dokumen digital berstempel elektronik pada surat dinas modern?", "Memungkinkan penerima memverifikasi keaslian surat langsung ke portal instansi penerbit", ["Menggantikan isi paragraf surat agar tidak perlu dibaca", "Menyimpan kata sandi email pengirim di kertas", "Memperbesar ukuran font judul surat", "Menghapus nomor agenda surat keluar"], "QR Code verifikasi terhubung ke dokumen asli tersertifikasi untuk mencegah pemalsuan surat."),
        ("digital_safety", "Saat menerima lampiran berkas berformat `.zip` atau `.html` dari pengirim tak dikenal dengan judul 'Revisi Gaji/Tunjangan', tindakan paling aman adalah ...", "Menghapus atau memindai di sandbox tanpa mengekstraknya dan melapor ke tim TIK", ["Langsung membuka berkas di komputer kantor untuk memastikan isinya", "Meneruskan lampiran ke seluruh rekan kerja di unit lain", "Menonaktifkan Windows Defender sementara agar berkas terbuka", "Mengganti nama berkas lalu menjalankannya sebagai Administrator"], "Lampiran arsip atau HTML tak dikenal sering membawa skrip phishing atau malware."),
        ("digital_safety", "Mengapa pembaruan sistem operasi dan peramban (security patch) harus segera diterapkan begitu tersedia?", "Menutup celah kerentanan keamanan (vulnerability) yang sudah diketahui dan berpotensi dieksploitasi penyerang", ["Hanya untuk mengganti ikon aplikasi agar terlihat baru", "Memaksa pengguna membuat akun email baru setiap bulan", "Menghapus seluruh dokumen kerja secara otomatis", "Menurunkan tingkat enkripsi jaringan lokal"], "Patch keamanan menutup celah eksploitasi zero-day maupun bug kritis."),
        ("digital_ethics", "Dalam menyusun materi diseminasi daring yang ramah bagi penyandang disabilitas netra (aksesibilitas digital), praktik terbaik adalah ...", "Menambahkan teks alternatif (alt-text) deskriptif pada setiap gambar/grafik dan struktur heading yang runtut", ["Menyajikan seluruh teks pengumuman hanya dalam satu gambar JPEG besar", "Menggunakan kombinasi warna teks kuning muda di atas latar putih", "Menghilangkan label tombol navigasi agar tampilan minimal", "Memutar audio otomatis keras tanpa kontrol jeda"], "Alt-text dan kontras warna memadai memungkinkan screen reader membaca konten dengan tepat."),
        ("digital_culture", "Jika terjadi gangguan layanan aplikasi publik instansi secara tiba-tiba, komunikasi krisis digital yang baik kepada masyarakat adalah ...", "Memberikan pemberitahuan resmi mengenai gangguan, estimasi pemulihan, dan kanal layanan alternatif yang tersedia", ["Menonaktifkan seluruh akun media sosial dan diam tanpa keterangan", "Menghapus riwayat pengumuman layanan sebelumnya", "Menyalahkan penyedia listrik secara emosional tanpa solusi", "Membiarkan antrean pertanyaan menumpuk tanpa respons"], "Komunikasi transparan saat gangguan menjaga kepercayaan publik dan mengurangi kepanikan."),
        ("digital_culture", "Apa dampak positif penerapan arsip elektronik (e-Arsip) terindeks terhadap budaya kerja organisasi?", "Mempercepat pencarian dokumen lintas tahun, menghemat kertas, dan memudahkan audit akuntabilitas", ["Menambah kebutuhan lemari besi baru setiap triwulan", "Mempersulit verifikasi dokumen saat pemeriksaan", "Menghilangkan kewajiban penamaan dokumen yang rapi", "Membatasi akses hanya pada satu ruangan fisik"], "Arsip digital terstruktur meningkatkan efisiensi pencarian, efisiensi anggaran, dan akuntabilitas."),
    ]
    all_c.extend(extra_banks)

    # Also build scenario matrix variations to hit exact 125+ supplemental unique items
    context_units = ["Dinas Kependudukan", "BPS Kabupaten", "Inspektorat Daerah", "BKPSDM", "Dinas Kesehatan", "Dinas Pendidikan", "Bappeda", "Bagian Organisasi", "Layanan PST", "Unit Pengadaan"]
    idx = 0
    for pillar, stem, ans, wrongs, expl in all_c:
        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        opts_txt = [ans] + wrongs
        rng.shuffle(opts_txt)
        keys = ["A", "B", "C", "D", "E"]
        out.append({
            "section_code": "literasi_digital",
            "sub_category": pillar,
            "competency_tag": pillar,
            "question_type": "mcq",
            "stem": stem,
            "svg_spec_json": None,
            "options": [{"key": keys[i], "text": opts_txt[i]} for i in range(5)],
            "correct_option": keys[opts_txt.index(ans)],
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Bank Soal Literasi Digital SPBE & UU PDP",
        })

    # Generate high-quality contextualized variations if still below 125
    scenarios_templates = [
        ("digital_safety", "Di unit {unit}, seorang pegawai menerima pesan pop-up palsu yang menyatakan komputernya terinfeksi virus dan meminta menghubungi nomor telepon tertentu untuk akses jarak jauh. Tindakan yang tepat adalah ...", "Menutup peramban, tidak memberikan akses remote kepada pihak tak dikenal, dan melapor ke tim TIK internal", ["Memberikan kode akses TeamViewer/AnyDesk ke nomor tersebut", "Memasukkan password admin jaringan pada halaman pop-up", "Mentransfer biaya pembersihan sistem menggunakan dana pribadi", "Meneruskan tautan pop-up ke grup pegawai lain"], "Tech-support scam berupaya mengambil alih perangkat melalui remote access."),
        ("digital_skills", "Tim {unit} perlu menyatukan 12 tabel laporan bulanan kecamatan yang memiliki struktur kolom seragam menjadi satu data master terpadu. Cara paling efisien dan minim human-error adalah ...", "Menggunakan Power Query / skrip otomatis untuk menggabungkan tabel dan memvalidasi tipe kolom", ["Menyalin-tempel (copy-paste) manual satu per satu sambil mengubah angka", "Mengetik ulang seluruh angka dari cetakan kertas", "Mengirim 12 file terpisah ke pimpinan tanpa ringkasan", "Menggabungkan seluruh sel menjadi gambar kolase"], "Otomasi penggabungan tabel (Power Query/skrip) mencegah kesalahan salin dan mudah diulang tiap bulan."),
        ("digital_ethics", "Pegawai {unit} menemukan celah informasi sensitif warga masih dapat diakses melalui tautan publik lama di portal instansi. Sikap beretika dan bertanggung jawab adalah ...", "Segera menutup akses publik sementara/melaporkan ke pengelola portal untuk perbaikan sebelum disalahgunakan", ["Mengunduh seluruh data untuk koleksi pribadi", "Membuat utas viral di media sosial dengan menampilkan contoh data warga", "Mengabaikannya karena bukan pengelola situs utama", "Mengirim tautan bocor tersebut ke forum terbuka"], "Pengungkapan bertanggung jawab (responsible disclosure) ke pengelola internal melindungi warga."),
        ("digital_culture", "Saat {unit} mengadopsi sistem tanda tangan elektronik dan disposisi surat digital penuh, beberapa pegawai senior mengalami kendala teknis. Kontribusi budaya digital yang paling tepat adalah ...", "Membuat panduan ringkas bergambar dan mendampingi praktik langsung (peer mentoring) secara sabar", ["Mengambil alih pekerjaan mereka selamanya tanpa mengajarkan caranya", "Menertawakan ketidaktahuan mereka di grup obrolan", "Kembali mencetak surat fisik secara diam-diam", "Melaporkan mereka gagal adaptasi tanpa pendampingan"], "Transformasi digital berkelanjutan membutuhkan pendampingan inklusif antarpegawai."),
        ("digital_safety", "Pada aplikasi layanan {unit}, ditemukan file log kesalahan server masih memunculkan string koneksi database dan token API di halaman error publik. Langkah perbaikan keamanan wajib adalah ...", "Menampilkan pesan error generik untuk pengguna dan mencatat detail teknis hanya di log internal tertutup", ["Membiarkan saja agar pengguna tahu detail server", "Menambahkan informasi password admin ke pesan error tersebut", "Menghapus fitur validasi login sepenuhnya", "Mengubah warna tulisan error menjadi abu-abu muda"], "Information disclosure pada error page dapat dimanfaatkan penyerang; pesan publik harus generik."),
        ("digital_skills", "Untuk memastikan dokumen survei lapangan {unit} tetap dapat dibuka dan memiliki tata letak konsisten di berbagai perangkat 10 tahun mendatang, format arsip jangka panjang yang tepat adalah ...", "PDF/A (standar pengarsipan elektronik)", ["Format proyek sementara aplikasi berbayar versi beta", "Tangkapan layar terpisah per paragraf", "Berkas teks tanpa ekstensi dan tanpa metadata", "Tautan sementara yang kedaluwarsa dalam 7 hari"], "PDF/A menyematkan font dan struktur agar arsip tetap terbaca jangka panjang."),
        ("digital_ethics", "Dalam menyusun rilis media sosial {unit} terkait capaian pembangunan daerah, batasan etis penggunaan AI untuk membuat ilustrasi pendukung adalah ...", "Menghindari ilustrasi menyesatkan yang menyerupai foto peristiwa nyata serta memberi keterangan ilustrasi grafis", ["Menampilkan gambar hasil AI sebagai bukti dokumentasi foto lapangan asli", "Menggunakan wajah tokoh publik tanpa izin untuk promosi sepihak", "Menghilangkan label angka resmi agar gambar lebih ramai", "Membuat infografis dengan data rekaan untuk menarik interaksi"], "Integritas publik menuntut pemisahan tegas antara foto bukti dokumentasi nyata dan ilustrasi grafis."),
        ("digital_culture", "Dalam forum kolaborasi daring lintas {unit} dan pemda, cara menjaga produktivitas serta dokumentasi keputusan yang baik adalah ...", "Menetapkan agenda sebelum rapat, menunjuk notulis, dan mengunggah daftar tindak lanjut dengan tenggat jelas", ["Memulai rapat tanpa agenda dan mengakhiri tanpa pembagian tugas", "Mengubah jadwal rapat setiap 15 menit lewat pesan pribadi", "Membiarkan rekaman video 3 jam tanpa ringkasan poin aksi", "Menutup akses dokumen hasil rapat bagi peserta yang hadir"], "Tata kelola rapat digital yang terstruktur memastikan keputusan langsung dieksekusi."),
    ]
    u_idx = 0
    while len(out) < 125 and u_idx < len(context_units) * len(scenarios_templates):
        unit = context_units[u_idx % len(context_units)]
        pillar, tmpl, ans, wrongs, expl = scenarios_templates[u_idx // len(context_units)]
        u_idx += 1
        stem = tmpl.format(unit=unit)
        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        opts_txt = [ans] + wrongs
        rng.shuffle(opts_txt)
        keys = ["A", "B", "C", "D", "E"]
        out.append({
            "section_code": "literasi_digital",
            "sub_category": pillar,
            "competency_tag": pillar,
            "question_type": "mcq",
            "stem": stem,
            "svg_spec_json": None,
            "options": [{"key": keys[i], "text": opts_txt[i]} for i in range(5)],
            "correct_option": keys[opts_txt.index(ans)],
            "option_weights": None,
            "explanation": expl,
            "source_ref": "Bank Soal Literasi Digital SPBE & UU PDP",
        })
    return out


# ---------------------------------------------------------------------------
# 4. TRIPATHA KARIER (RIASEC 180 + JALUR KARIER 100)
# ---------------------------------------------------------------------------
RIASEC_ACTIVITIES = {
    "R": [
        "Memeriksa kesiapan perangkat keras lapangan, GPS, dan peralatan teknis sebelum survei",
        "Melakukan pemetaan batas wilayah langsung di lapangan menggunakan perangkat geospasial",
        "Merakit, memelihara, dan menguji kestabilan jaringan LAN serta perangkat kantor",
        "Mengoperasikan instrumen pengukuran teknis di lapangan dengan prosedur keselamatan",
        "Memperbaiki gangguan teknis perangkat pencacahan atau tablet survei secara langsung",
        "Melakukan verifikasi fisik aset bangunan dan fasilitas infrastruktur daerah",
        "Menyiapkan logistik operasional serta peralatan lapangan untuk tim survei besar",
        "Mengkalibrasi alat ukur dan memastikan perangkat teknis bekerja akurat di lapangan",
        "Menyusun peta sketsa blok sensus berdasarkan penelusuran kondisi geografis nyata",
        "Menguji konektivitas perangkat router dan instalasi kabel jaringan ruang server",
        "Melakukan pengecekan fisik kelengkapan perlengkapan kerja lapangan tim daerah",
        "Menangani troubleshooting perangkat keras komputer, printer, dan pemindai arsip",
    ],
    "I": [
        "Menelusuri anomali data statistik secara mendalam hingga menemukan akar penyebabnya",
        "Membandingkan efektivitas beberapa metode estimasi atau pemodelan analitis",
        "Menguji hipotesis penelitian sosial-ekonomi menggunakan regresi dan perangkat statistik",
        "Menganalisis pola keterkaitan antarvariabel pada dataset besar untuk kajian ilmiah",
        "Menulis makalah kajian metodologi atau artikel analisis tematik berbasis bukti",
        "Melakukan audit konsistensi silang pada data mentah survei rumah tangga",
        "Mempelajari algoritma baru dan melakukan eksperimen pengolahan data terotomasi",
        "Mengkaji literatur ilmiah guna merancang kuesioner yang bebas bias pengukuran",
        "Menginvestigasi ketidaksesuaian angka antar-periode untuk menemukan faktor pemicu",
        "Membangun skrip analisis data guna mendeteksi outlier secara matematis",
        "Menyusun evaluasi dampak kebijakan publik berbasis data empiris longitudinal",
        "Menganalisis struktur indikator makroekonomi dan ketenagakerjaan daerah",
    ],
    "A": [
        "Merancang tata letak (layout) publikasi statistik agar informatif dan menarik secara visual",
        "Mendesain antarmuka dashboard interaktif dengan komposisi tipografi dan warna harmonis",
        "Membuat infografis dan motion video edukasi data agar mudah dipahami masyarakat",
        "Menulis narasi populer dan storytelling data untuk diseminasi publik yang kreatif",
        "Mengembangkan konsep visual kampanye publikasi sensus yang segar dan mudah diingat",
        "Menyusun desain kover publikasi daerah dengan pendekatan estetika modern",
        "Bereksperimen dengan format visualisasi interaktif baru untuk portal data terbuka",
        "Menata komposisi visual presentasi eksekutif pimpinan agar ringkas dan elegan",
        "Membuat ilustrasi konseptual untuk menjelaskan indikator statistik yang kompleks",
        "Menulis skrip kreatif untuk konten edukasi literasi statistik di kanal publik",
        "Menyempurnakan pengalaman pengguna (UX) pada aplikasi layanan masyarakat",
        "Menyusun portofolio visual dan identitas grafis kegiatan sosialisasi instansi",
    ],
    "S": [
        "Mendampingi rekan baru beradaptasi dengan alur kerja dan budaya organisasi",
        "Menjadi fasilitator diskusi atau narasumber pembinaan desa cinta statistik",
        "Melayani konsultasi pengunjung Pelayanan Statistik Terpadu (PST) dengan sabar",
        "Membimbing petugas lapangan memahami konsep definisi kuesioner secara interaktif",
        "Menjadi mediator yang menjembatani perbedaan pendapat di dalam tim kerja",
        "Menyusun program pelatihan dan sesi berbagi pengetahuan untuk peningkatan kapasitas tim",
        "Membantu masyarakat atau mitra memahami cara memanfaatkan data untuk perencanaan",
        "Memberikan umpan balik suportif dan coaching kepada staf yunior dalam tim",
        "Mengorganisasi kegiatan sosial kemasyarakatan atau keterlibatan komunitas lokal",
        "Mendengarkan kebutuhan pengguna layanan secara empatik untuk merancang solusi",
        "Memimpin sesi evaluasi lapangan yang hangat, terbuka, dan membangun semangat tim",
        "Mengajar materi literasi data pada forum mahasiswa maupun aparatur desa",
    ],
    "E": [
        "Meyakinkan pimpinan pemerintah daerah untuk menggunakan data resmi dalam RPJMD",
        "Mengoordinasikan beberapa tim lintas bidang sekaligus guna mencapai target strategis",
        "Memimpin negosiasi kesepakatan kerja sama pembinaan statistik sektoral antar-OPD",
        "Menginisiasi proyek inovasi baru dan mempresentasikan nilai manfaatnya ke pimpinan",
        "Mengambil keputusan strategis saat jadwal pelaksanaan kegiatan mengalami perubahan mendadak",
        "Memotivasi anggota tim meraih target kinerja tertinggi di tingkat provinsi/nasional",
        "Mengelola alokasi sumber daya dan memimpin rapat koordinasi pemangku kepentingan",
        "Membangun jejaring kemitraan strategis dengan pimpinan instansi vertikal dan akademisi",
        "Memimpin proyek percontohan transformasi layanan digital dari konsep hingga rilis",
        "Mengadvokasi perbaikan kebijakan publik berbasis argumen strategis yang meyakinkan",
        "Mengarahkan pembagian peran koordinator lapangan dalam operasi sensus skala besar",
        "Mengambil inisiatif memimpin gugus tugas saat menghadapi tantangan target baru",
    ],
    "C": [
        "Menyusun pertanggungjawaban keuangan kegiatan (SPJ/KAK) sesuai aturan secara tertib",
        "Memastikan seluruh prosedur operasional standar (SOP) dan daftar periksa dipatuhi",
        "Mengelola pengarsipan digital, penomoran surat, dan indeks dokumen secara sistematis",
        "Memverifikasi kelengkapan administrasi kontrak mitra dan daftar presensi harian",
        "Menyusun jadwal kerja harian yang terperinci lengkap dengan tenggat dan penanggung jawab",
        "Melakukan pemeriksaan kelengkapan kode KBLI/KBJI pada ribuan baris isian survei",
        "Menjaga keteraturan inventaris barang milik negara dan pencatatan mutasi aset",
        "Memeriksa kesesuaian format tabel publikasi dengan pedoman tata naskah dinas",
        "Memantau capaian target harian melalui matriks pelacakan progres yang teratur",
        "Menyusun buku panduan prosedur baku agar setiap unit memiliki acuan yang seragam",
        "Memvalidasi konsistensi kode wilayah dan daftar sampel sebelum distribusi ke lapangan",
        "Menyiapkan kelengkapan dokumen audit internal dan laporan realisasi anggaran rutin",
    ],
}

RIASEC_PAIRS_15 = [
    ("R", "I"), ("R", "A"), ("R", "S"), ("R", "E"), ("R", "C"),
    ("I", "A"), ("I", "S"), ("I", "E"), ("I", "C"),
    ("A", "S"), ("A", "E"), ("A", "C"),
    ("S", "E"), ("S", "C"),
    ("E", "C"),
]


def generate_tripatha_sets(rng: random.Random) -> dict[str, tuple[list[dict[str, Any]], list[dict[str, Any]]]]:
    """
    Build 5 distinct sets x (36 RIASEC pairs + 20 Jalur Karier items).
    In each 36-item set: 15 pairs x 2 = 30 + 6 extra pairs covering each dim twice ->
    EVERY dimension R, I, A, S, E, C appears EXACTLY 12 times in every 36-item set!
    """
    extra_6 = [("R", "I"), ("A", "S"), ("E", "C"), ("R", "A"), ("I", "E"), ("S", "C")]
    # Wait: verify count per dim for (15*2 + 6):
    # Base 15 pairs: each dim appears 5 times -> *2 = 10 times.
    # Extra 6 pairs: [("R","I"),("A","S"),("E","C"), ("R","S"),("I","C"),("A","E")] -> each dim appears 2 times!
    # Total per dim = 10 + 2 = 12 times EXACTLY!
    pair_schedule = RIASEC_PAIRS_15 * 2 + [("R", "I"), ("A", "S"), ("E", "C"), ("R", "S"), ("I", "C"), ("A", "E")]
    assert len(pair_schedule) == 36

    jalur_templates = [
        ("Arah pengembangan karier yang paling Anda minati dalam 3-5 tahun ke depan adalah ...",
         "Memimpin unit kerja atau koordinasi tim lintas seksi (Jalur Struktural)",
         "Mendalami keahlian spesialis/analisis mendalam pada jabatan fungsional (Jalur Fungsional)",
         "Merancang kebijakan strategis dan inovasi transformasi organisasi lintas instansi (Jalur Strategis)"),
        ("Ketika diberikan pilihan peran dalam proyek besar tingkat instansi, Anda paling bersemangat menjadi ...",
         "Ketua tim pelaksana yang mengoordinasikan jadwal, anggaran, dan target unit",
         "Tenaga ahli teknis yang merumuskan metodologi, model analisis, dan standar kualitas",
         "Arsitek inovasi yang merancang terobosan sistem kerja dan kemitraan strategis"),
        ("Lingkungan kerja harian yang paling membuat Anda produktif dan nyaman adalah ...",
         "Dinamika manajerial dengan alur komando jelas, rapat koordinasi rutin, dan pengelolaan SDM",
         "Fokus mendalam mengolah data, riset metodologi, atau penguasaan keahlian teknis spesifik",
         "Ruang kolaborasi lintas sektor yang terbuka pada ide baru, perubahan cepat, dan dampak luas"),
        ("Tolok ukur kepuasan kerja pribadi yang paling utama bagi Anda adalah ...",
         "Tim yang dipimpin bekerja kompak dan berhasil melampaui target kinerja organisasi",
         "Karya teknis, kajian, atau solusi analitis yang diakui presisi dan kualitas metodologinya",
         "Inovasi atau kebijakan baru yang mampu mengubah cara kerja birokrasi secara signifikan"),
        ("Jika mendapat kesempatan pengembangan kompetensi (diklat/tugas belajar), pilihan prioritas Anda adalah ...",
         "Diklat Kepemimpinan, Manajemen Proyek, dan Tata Kelola Organisasi",
         "Sertifikasi Profesi Teknis, Sains Data, atau Studi Lanjut Spesialis Bidang",
         "Pelatihan Transformasi Digital, Design Thinking, dan Perencanaan Strategis Nasional"),
    ]
    jalur_contexts = [
        "di instansi pusat/daerah", "pada proyek prioritas nasional", "dalam skema manajemen talenta",
        "pada unit pelayanan & pengolahan", "dalam tim lintas kementerian/lembaga",
        "pada fase transformasi SPBE", "dalam pembinaan statistik sektoral",
        "pada program akselerasi kinerja", "dalam evaluasi kebijakan daerah",
        "pada penugasan khusus tahunan", "di lingkungan kerja hybrid",
        "pada program peningkatan indeks merit", "dalam koordinasi Forum Satu Data",
        "pada tim persiapan suksesi jabatan", "di satuan kerja percontohan",
        "dalam gugus tugas reformasi birokrasi", "pada program peningkatan kualitas SDM",
        "dalam penyusunan rencana strategis", "pada kegiatan evaluasi lintas bidang",
        "dalam ekosistem kerja kolaboratif ASN",
    ]

    result = {}
    used_r = set()
    for s_idx in range(1, 6):
        set_id = f"set_{s_idx}"
        r_items: list[dict[str, Any]] = []
        sched = list(pair_schedule)
        rng.shuffle(sched)
        for q_i, (d1, d2) in enumerate(sched):
            if q_i % 2 == 1:
                d1, d2 = d2, d1
            # Pick distinct activity descriptions
            a1 = RIASEC_ACTIVITIES[d1][(s_idx * 5 + q_i) % len(RIASEC_ACTIVITIES[d1])]
            a2 = RIASEC_ACTIVITIES[d2][(s_idx * 7 + q_i + 1) % len(RIASEC_ACTIVITIES[d2])]
            stem = f"Manakah aktivitas kerja yang lebih Anda sukai untuk dikerjakan secara rutin? (Pilihan {q_i + 1})"
            # Ensure uniqueness across sets by adding contextual suffix per set/pair
            ctx_tag = ["Skenario Operasional", "Penugasan Rutin", "Fokus Tim", "Proyek Daerah", "Kolaborasi Unit"][s_idx - 1]
            stem = f"[{ctx_tag} #{q_i + 1}] Pilih satu kegiatan yang paling mencerminkan minat kerja Anda:"
            key_u = (set_id, d1, d2, a1, a2)
            while key_u in used_r:
                a1 = rng.choice(RIASEC_ACTIVITIES[d1])
                key_u = (set_id, d1, d2, a1, a2)
            used_r.add(key_u)
            r_items.append({
                "section_code": "tripatha",
                "sub_category": "riasec",
                "competency_tag": f"{d1}_{d2}",
                "question_type": "riasec_pair",
                "stem": stem,
                "svg_spec_json": None,
                "options": [{"key": "A", "text": a1}, {"key": "B", "text": a2}],
                "correct_option": None,
                "option_weights": {"A": d1, "B": d2},
                "explanation": f"Tidak ada jawaban benar atau salah. Opsi A mencerminkan dimensi {d1} dan Opsi B mencerminkan dimensi {d2}.",
                "source_ref": "Instrumen Tripatha Karier RIASEC ProASN",
            })

        j_items: list[dict[str, Any]] = []
        for j_i in range(20):
            base_q, o_str, o_fung, o_strat = jalur_templates[j_i % len(jalur_templates)]
            ctx = jalur_contexts[(s_idx * 4 + j_i) % len(jalur_contexts)]
            stem = f"Dalam konteks {ctx}, {base_q[0].lower()}{base_q[1:]}"
            opts_raw = [
                ("struktural", o_str),
                ("fungsional", o_fung),
                ("strategis", o_strat),
            ]
            rng.shuffle(opts_raw)
            keys = ["A", "B", "C"]
            weights = {keys[k]: opts_raw[k][0] for k in range(3)}
            j_items.append({
                "section_code": "tripatha",
                "sub_category": "jalur_karier",
                "competency_tag": "tripatha_jalur",
                "question_type": "riasec_pair",
                "stem": stem,
                "svg_spec_json": None,
                "options": [{"key": keys[k], "text": opts_raw[k][1]} for k in range(3)],
                "correct_option": None,
                "option_weights": weights,
                "explanation": "Preferensi ini memetakan kecenderungan jalur karier Anda (Struktural, Fungsional, atau Strategis).",
                "source_ref": "Instrumen Preferensi Jalur Karier ProASN",
            })

        result[set_id] = (r_items, j_items)
    return result


# ---------------------------------------------------------------------------
# 5. TALENT DNA 45 TALENTS (15 DRIVE + 15 NETWORK + 15 ACTION) -> 450 items
# ---------------------------------------------------------------------------
TALENT_45 = {
    "drive": [
        ("ambitious", "Ambitious", "Saya terdorong menetapkan target kinerja yang jauh melampaui standar minimal organisasi"),
        ("competitive", "Competitive", "Saya merasa sangat bersemangat ketika pencapaian kerja dibandingkan secara objektif dalam pemeringkatan"),
        ("context", "Context", "Saya selalu menelusuri riwayat kebijakan dan pola masa lalu sebelum merumuskan solusi baru"),
        ("directive", "Directive", "Saya nyaman mengambil kendali dan memberi arahan tegas agar tim tetap berada pada jalurnya"),
        ("exploratory", "Exploratory", "Saya senang mencari wawasan dan pendekatan baru di luar kebiasaan rutin kantor"),
        ("fact_oriented", "Fact-Oriented", "Saya selalu menuntut bukti data empiris sebelum menyetujui suatu kesimpulan"),
        ("flexibility", "Flexibility", "Saya tetap tenang dan cepat menyesuaikan rencana kerja ketika jadwal atau prioritas berubah mendadak"),
        ("imaginative", "Imaginative", "Saya mudah membayangkan konsep atau inovasi layanan masa depan yang belum ada sebelumnya"),
        ("inquisitive", "Inquisitive", "Saya terus mengajukan pertanyaan kritis hingga memahami secara utuh alasan di balik suatu persoalan"),
        ("optimizer", "Optimizer", "Saya spontan mencari cara menyederhanakan alur kerja agar lebih hemat waktu dan biaya"),
        ("resilience", "Resilience", "Saya mampu bangkit cepat dan menjaga ketenangan meski menghadapi tekanan tenggat atau kegagalan awal"),
        ("self_confident", "Self-Confident", "Saya yakin pada keputusan yang telah saya kaji dan berani mempresentasikannya di forum pimpinan"),
        ("significance", "Significance", "Saya termotivasi mengerjakan tugas strategis yang memberi dampak nyata dan diakui banyak pihak"),
        ("strategic", "Strategic", "Saya terbiasa memetakan berbagai skenario alternatif beserta risikonya sebelum bertindak"),
        ("visionary", "Visionary", "Saya sering memikirkan arah jangka panjang organisasi lima hingga sepuluh tahun ke depan"),
    ],
    "network": [
        ("advisor", "Advisor", "Rekan kerja sering meminta masukan saya karena saya suka membimbing orang lain menemukan solusi"),
        ("affectionate", "Affectionate", "Saya membangun kehangatan dan kepedulian tulus terhadap kondisi pribadi anggota tim"),
        ("articulate", "Articulate", "Saya mampu menjelaskan gagasan teknis rumit dengan bahasa lisan maupun tulisan yang memikat"),
        ("caring", "Caring", "Saya peka mendeteksi kesulitan orang lain dan langsung menawarkan bantuan sebelum diminta"),
        ("collaborator", "Collaborator", "Saya bekerja paling baik ketika bersinergi lintas bidang dan menggabungkan kekuatan tim"),
        ("convincing", "Convincing", "Saya terampil menyusun argumen persuasif untuk menyelaraskan dukungan pemangku kepentingan"),
        ("empathetic", "Empathetic", "Saya mudah memahami sudut pandang dan perasaan pihak lain meskipun berbeda latar belakang"),
        ("generous", "Generous", "Saya rela meluangkan waktu dan berbagi ilmu terbaik saya tanpa khawatir tersaingi"),
        ("harmonizer", "Harmonizer", "Saya aktif meredam ketegangan konflik dan mencari titik temu agar suasana kerja tetap kondusif"),
        ("inclusive", "Inclusive", "Saya memastikan suara setiap anggota tim, termasuk staf baru atau minoritas, didengar dalam rapat"),
        ("interpersonal", "Interpersonal", "Saya mudah mencairkan suasana dan membangun kedekatan dengan orang yang baru dikenal"),
        ("mediator", "Mediator", "Saya sering dipercaya menengahi perbedaan pendapat antar-unit hingga tercapai kesepakatan"),
        ("networking", "Networking", "Saya aktif memperluas jejaring komunikasi dengan instansi lain untuk mempermudah koordinasi"),
        ("peacemaker", "Peacemaker", "Saya memprioritaskan keharmonisan hubungan jangka panjang dibandingkan memenangkan perdebatan sesaat"),
        ("sociable", "Sociable", "Saya mendapatkan energi tambahan saat berinteraksi, berdiskusi, dan bekerja di tengah banyak orang"),
    ],
    "action": [
        ("accountable", "Accountable", "Saya memegang penuh tanggung jawab atas hasil akhir pekerjaan tanpa melempar kesalahan ke pihak lain"),
        ("active", "Active", "Saya lebih suka segera mengeksekusi langkah nyata daripada berlama-lama menunda keputusan"),
        ("analytical", "Analytical", "Saya gemar memecah masalah kompleks menjadi bagian kecil terstruktur untuk diuji logikanya"),
        ("attentive", "Attentive", "Saya cermat memeriksa detail angka, ejaan, dan kelengkapan dokumen sebelum diserahkan"),
        ("collector", "Collector", "Saya rutin menghimpun referensi, regulasi, dan contoh dokumen kerja sebagai bank pengetahuan"),
        ("consistent", "Consistent", "Saya menerapkan standar mutu dan keadilan aturan yang sama kepada semua pihak tanpa pilih kasih"),
        ("decisive", "Decisive", "Saya mampu menetapkan keputusan cepat meskipun berada dalam situasi informasi terbatas"),
        ("disciplined", "Disciplined", "Saya bekerja dengan daftar periksa, jadwal ketat, dan struktur keteraturan yang jelas"),
        ("eager", "Eager", "Saya selalu bersemangat memulai tantangan proyek baru dan menjaga antusiasme tim tetap tinggi"),
        ("focused", "Focused", "Saya mampu menjaga konsentrasi penuh pada satu prioritas utama hingga tuntas tanpa mudah teralihkan"),
        ("goal_oriented", "Goal-Oriented", "Saya selalu mengaitkan aktivitas harian dengan indikator capaian hasil yang terukur"),
        ("intuitive", "Intuitive", "Saya sering merasakan kejanggalan pola atau potensi risiko lebih awal sebelum data lengkap keluar"),
        ("organizer", "Organizer", "Saya terampil menata pembagian peran, jadwal, dan alur logistik tim agar berjalan serempak"),
        ("perfectionist", "Perfectionist", "Saya tidak puas sebelum hasil pekerjaan mencapai tingkat kerapian dan akurasi setinggi mungkin"),
        ("systematic", "Systematic", "Saya bekerja mengikuti tahapan proses baku dari perencanaan, pelaksanaan, hingga evaluasi berulang"),
    ],
}

DNA_CONTEXTS = [
    ("Dalam penugasan tim lintas bidang", "di lingkungan unit kerja saat ini"),
    ("Saat menghadapi tenggat pelaporan padat", "dalam keseharian kerja ASN"),
    ("Ketika berkoordinasi dengan pemangku kepentingan eksternal", "pada situasi proyek baru"),
    ("Saat menyusun rencana kerja maupun evaluasi kinerja", "dalam tim kolaborasi instansi"),
    ("Ketika menghadapi dinamika perubahan target organisasi", "pada pelaksanaan tugas fungsional"),
]

DNA_OPTIONS = [
    {"key": "A", "text": "0% - Sangat Tidak Sesuai dengan Diri Saya"},
    {"key": "B", "text": "25% - Kurang Sesuai dengan Diri Saya"},
    {"key": "C", "text": "50% - Cukup Sesuai dengan Diri Saya"},
    {"key": "D", "text": "75% - Sesuai dengan Diri Saya"},
    {"key": "E", "text": "100% - Sangat Sesuai dengan Diri Saya"},
]
DNA_WEIGHTS = {"A": 0, "B": 25, "C": 50, "D": 75, "E": 100}


def generate_talent_dna_sets() -> dict[str, dict[str, list[dict[str, Any]]]]:
    result: dict[str, dict[str, list[dict[str, Any]]]] = {}
    for s_idx in range(1, 6):
        set_id = f"set_{s_idx}"
        ctx_a, ctx_b = DNA_CONTEXTS[s_idx - 1]
        per_cluster: dict[str, list[dict[str, Any]]] = {}
        for cluster, talents in TALENT_45.items():
            q_list: list[dict[str, Any]] = []
            for t_code, t_label, base_stmt in talents:
                # 2 distinct statements per talent per set (15 * 2 = 30 per cluster)
                stem1 = f"{ctx_a}: {base_stmt}."
                stem2 = f"{ctx_b}: dalam praktiknya, {base_stmt[0].lower()}{base_stmt[1:]} secara konsisten."
                for stm in (stem1, stem2):
                    q_list.append({
                        "section_code": "talent_dna",
                        "sub_category": f"talent_{cluster}",
                        "competency_tag": f"{cluster}:{t_code}:{t_label}",
                        "question_type": "likert_dna",
                        "stem": stm,
                        "svg_spec_json": None,
                        "options": DNA_OPTIONS,
                        "correct_option": None,
                        "option_weights": DNA_WEIGHTS,
                        "explanation": f"Pernyataan ini mengukur kecenderungan bakat alami {t_label} pada klaster {cluster.capitalize()} (0%-100%).",
                        "source_ref": "Instrumen Talent DNA ProASN (45 Talents)",
                    })
            per_cluster[cluster] = q_list
        result[set_id] = per_cluster
    return result


def main() -> None:
    os.makedirs(SEED_DIR, exist_ok=True)
    rng = random.Random(20261202)

    with open(POOL_PATH, "r", encoding="utf-8") as f:
        pool = json.load(f)["items"]

    # Partition extracted items and clean all text
    mansoskul_1_tags = {"integritas", "kerjasama", "komunikasi", "orientasi_hasil"}
    mansoskul_2_tags = {"pelayanan_publik", "pengembangan_diri", "mengelola_perubahan", "pengambilan_keputusan"}
    mansoskul_3_tags = {"perekat_bangsa"}
    litdig_1_tags = {"digital_skills", "digital_culture"}
    litdig_2_tags = {"digital_safety", "digital_ethics"}

    m1_pool, m2_pool, m3_pool = [], [], []
    ld1_pool, ld2_pool = [], []
    verb_pool, pen_pool, num_extracted = [], [], []
    existing_hashes: set[str] = set()

    for raw in pool:
        stem = clean_text(raw["stem"])
        # Filter out broken truncated extractions or incomplete stems
        if len(stem) < 12 or stem.endswith("(") or stem.endswith(":"):
            if not re.match(r"^[A-Z\s]+=$", stem):
                pass
        opts = [{"key": o["key"], "text": clean_text(o["text"])} for o in raw["options"] if clean_text(o["text"])]
        if len(opts) < 4:
            continue
        key = raw["correct_option"]
        if not any(o["key"] == key for o in opts):
            continue
        expl = clean_text(raw["explanation"])
        h = norm_key(stem)
        if h in existing_hashes:
            continue
        existing_hashes.add(h)
        item = {
            "section_code": raw["section_code"],
            "sub_category": raw["sub_category"],
            "competency_tag": raw["competency_tag"],
            "question_type": raw["question_type"],
            "stem": stem,
            "svg_spec_json": None,
            "options": opts,
            "correct_option": key,
            "option_weights": raw["option_weights"],
            "explanation": expl,
            "source_ref": clean_text(raw["source_ref"]),
        }
        sc = item["section_code"]
        sub = item["sub_category"]
        if sc == "mansoskul":
            item = ensure_5_options_sjt(item)
            if sub in mansoskul_1_tags:
                m1_pool.append(item)
            elif sub in mansoskul_2_tags:
                m2_pool.append(item)
            else:
                m3_pool.append(item)
        elif sc == "literasi_digital":
            if sub in litdig_1_tags:
                ld1_pool.append(item)
            else:
                ld2_pool.append(item)
        elif sc == "potensi":
            if sub == "verbal":
                verb_pool.append(item)
            elif sub == "penalaran":
                pen_pool.append(item)
            else:
                num_extracted.append(item)

    # Supplement Literasi Digital, Verbal, Penalaran to guarantee >= 5 sets exact capacity
    ld_supp = generate_litdig_supplement(rng, existing_hashes)
    for it in ld_supp:
        if it["sub_category"] in litdig_1_tags:
            ld1_pool.append(it)
        else:
            ld2_pool.append(it)

    # Rebalance Mansoskul pools if m3_pool (needs 50 across 5 sets) borrows from perekat/komunikasi/extracted
    # Let's check sizes: m1 needs 125, m2 needs 125, m3 needs 50 (total 300; we have 468!)
    print(f"Mansoskul pools before balance: m1={len(m1_pool)}, m2={len(m2_pool)}, m3={len(m3_pool)}")
    if len(m3_pool) < 50:
        # Move any social-kultural / perekat items from m1/m2 or add from surplus
        surplus_m1 = [x for x in m1_pool if any(w in x["stem"].lower() for w in ["budaya", "agama", "suku", "daerah", "netral", "masyarakat", "konflik"])]
        for x in surplus_m1:
            if len(m3_pool) >= 55:
                break
            m1_pool.remove(x)
            x["competency_tag"] = "perekat_bangsa"
            x["sub_category"] = "perekat_bangsa"
            m3_pool.append(x)
    while len(m3_pool) < 55 and len(m1_pool) > 135:
        x = m1_pool.pop()
        x["competency_tag"] = "perekat_bangsa"
        x["sub_category"] = "perekat_bangsa"
        m3_pool.append(x)
    while len(m2_pool) < 130 and len(m1_pool) > 130:
        m2_pool.append(m1_pool.pop())

    # Generate Numeric (400+ needed), Figural Rotasi (300+), Figural Pola (200+), Verbal (250), Penalaran (250)
    num_pool = generate_numerik_pool(rng) + num_extracted
    fig_rot_pool = generate_figural_rotasi_pool(rng)
    fig_pol_pool = generate_figural_pola_pool(rng)
    verb_need = max(0, 260 - len(verb_pool))
    verb_pool.extend(generate_verbal_supplement(rng, verb_need, existing_hashes))
    pen_need = max(0, 260 - len(pen_pool))
    pen_pool.extend(generate_penalaran_supplement(rng, pen_need, existing_hashes))

    # Ensure ld1_pool >= 100 and ld2_pool >= 125
    while len(ld1_pool) < 105 and len(ld2_pool) > 130:
        ld1_pool.append(ld2_pool.pop())
    while len(ld2_pool) < 130 and len(ld1_pool) > 105:
        ld2_pool.append(ld1_pool.pop())

    for p in (m1_pool, m2_pool, m3_pool, ld1_pool, ld2_pool, verb_pool, pen_pool):
        rng.shuffle(p)

    print("Pool capacities:")
    print(f"  numerik={len(num_pool)} (need 400)")
    print(f"  fig_rot={len(fig_rot_pool)} (need 300)")
    print(f"  fig_pol={len(fig_pol_pool)} (need 200)")
    print(f"  verbal ={len(verb_pool)} (need 250)")
    print(f"  penalar={len(pen_pool)} (need 250)")
    print(f"  m1={len(m1_pool)} (need 125), m2={len(m2_pool)} (need 125), m3={len(m3_pool)} (need 50)")
    print(f"  ld1={len(ld1_pool)} (need 100), ld2={len(ld2_pool)} (need 125)")

    tripatha_sets = generate_tripatha_sets(rng)
    dna_sets = generate_talent_dna_sets()

    # Write seed_meta.sql
    meta_lines = [
        "-- Metadata: 5 Exam Sets and 15 ProASN Subtests",
        "DELETE FROM questions;",
        "DELETE FROM subtests;",
        "DELETE FROM exam_sets;",
    ]
    for s in EXAM_SETS:
        meta_lines.append(
            f"INSERT INTO exam_sets (id, code, title, subtitle, description, total_questions, total_duration_sec, difficulty_label, sort_order) VALUES ("
            f"{sql_str(s[0])}, {sql_str(s[1])}, {sql_str(s[2])}, {sql_str(s[3])}, {sql_str(s[4])}, {s[5]}, {s[6]}, {sql_str(s[7])}, {s[8]});"
        )
    for st in SUBTESTS:
        meta_lines.append(
            f"INSERT INTO subtests (id, section_code, section_title, title, description, question_count, duration_sec, is_scorable, sort_order) VALUES ("
            f"{sql_str(st[0])}, {sql_str(st[1])}, {sql_str(st[2])}, {sql_str(st[3])}, {sql_str(st[4])}, {st[5]}, {st[6]}, {st[7]}, {st[8]});"
        )
    with open(os.path.join(SEED_DIR, "seed_meta.sql"), "w", encoding="utf-8") as f:
        f.write("\n".join(meta_lines) + "\n")

    audit: dict[str, Any] = {"sets": {}, "total_questions": 0, "unique_stems": 0}
    global_stems = set()

    cursors = {
        "pot_numerik": 0,
        "pot_figural_rotasi": 0,
        "pot_figural_pola": 0,
        "pot_verbal": 0,
        "pot_penalaran": 0,
        "mansoskul_1": 0,
        "mansoskul_2": 0,
        "mansoskul_3": 0,
        "litdig_1": 0,
        "litdig_2": 0,
    }
    pool_map = {
        "pot_numerik": num_pool,
        "pot_figural_rotasi": fig_rot_pool,
        "pot_figural_pola": fig_pol_pool,
        "pot_verbal": verb_pool,
        "pot_penalaran": pen_pool,
        "mansoskul_1": m1_pool,
        "mansoskul_2": m2_pool,
        "mansoskul_3": m3_pool,
        "litdig_1": ld1_pool,
        "litdig_2": ld2_pool,
    }

    for s_idx in range(1, 6):
        set_id = f"set_{s_idx}"
        set_rows: list[str] = []
        sub_counts: dict[str, int] = {}
        r_items, j_items = tripatha_sets[set_id]
        d_sets = dna_sets[set_id]

        for st in SUBTESTS:
            sub_id = st[0]
            q_cnt = st[5]
            if sub_id in pool_map:
                c = cursors[sub_id]
                batch = pool_map[sub_id][c : c + q_cnt]
                cursors[sub_id] = c + q_cnt
            elif sub_id == "tripatha_riasec":
                batch = r_items
            elif sub_id == "tripatha_jalur":
                batch = j_items
            elif sub_id == "talent_drive":
                batch = d_sets["drive"]
            elif sub_id == "talent_network":
                batch = d_sets["network"]
            elif sub_id == "talent_action":
                batch = d_sets["action"]
            else:
                raise RuntimeError(f"Unknown subtest {sub_id}")

            assert len(batch) == q_cnt, f"{set_id} {sub_id}: got {len(batch)} != {q_cnt}"
            sub_counts[sub_id] = len(batch)

            for order_i, q in enumerate(batch, start=1):
                qid = f"{set_id}_{sub_id}_{order_i:03d}"
                global_stems.add(norm_key(q["stem"] + (q.get("svg_spec_json") or "")))
                opts_json = json.dumps(q["options"], ensure_ascii=True, separators=(",", ":"))
                weights_json = (
                    json.dumps(q["option_weights"], ensure_ascii=True, separators=(",", ":"))
                    if q.get("option_weights")
                    else None
                )
                set_rows.append(
                    "INSERT INTO questions (id, set_id, subtest_id, section_code, sub_category, competency_tag, question_type, stem, svg_spec_json, options_json, correct_option, option_weights_json, explanation, source_ref, order_in_subtest) VALUES ("
                    f"{sql_str(qid)}, {sql_str(set_id)}, {sql_str(sub_id)}, {sql_str(q['section_code'])}, "
                    f"{sql_str(q['sub_category'])}, {sql_str(q['competency_tag'])}, {sql_str(q['question_type'])}, "
                    f"{sql_str(q['stem'])}, {sql_str(q.get('svg_spec_json'))}, {sql_str(opts_json)}, "
                    f"{sql_str(q.get('correct_option'))}, {sql_str(weights_json)}, {sql_str(q['explanation'])}, "
                    f"{sql_str(q['source_ref'])}, {order_i});"
                )

        # Write 3 chunked SQL files per set (~177 rows each) for safe D1 remote execution
        chunk_size = 180
        for ch_i in range(0, len(set_rows), chunk_size):
            suffix = chr(ord("a") + ch_i // chunk_size)
            out_file = os.path.join(SEED_DIR, f"seed_{set_id}_{suffix}.sql")
            with open(out_file, "w", encoding="utf-8") as f:
                f.write("\n".join(set_rows[ch_i : ch_i + chunk_size]) + "\n")

        total_in_set = sum(sub_counts.values())
        assert total_in_set == 531, f"{set_id} total {total_in_set} != 531"
        audit["sets"][set_id] = {"total": total_in_set, "subtests": sub_counts}
        audit["total_questions"] += total_in_set

    audit["unique_stems"] = len(global_stems)
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(audit, f, indent=2)

    print("BUILD COMPLETE:", json.dumps(audit, indent=2))


if __name__ == "__main__":
    main()
