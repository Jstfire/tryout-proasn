"""Generators for Potensi Tes II (Numerik Dasar 5x30=150) and Tes III (Komparasi Cepat A vs B 5x150=750)."""

from __future__ import annotations

from fractions import Fraction
import random
from typing import Any

from . import assert_clean_content, clean_text, norm_key, shuffle_4_options


def _make_numeric_4opt(
    rng: random.Random, stem: str, ans_val: Any, wrongs: list[Any], fmt, expl: str
) -> dict[str, Any]:
    ans_str = clean_text(fmt(ans_val))
    uniq: list[str] = []
    for w in wrongs:
        ws = clean_text(fmt(w))
        if ws != ans_str and ws not in uniq:
            uniq.append(ws)
    offset_step = 1
    while len(uniq) < 3:
        if isinstance(ans_val, int):
            cand = ans_val + rng.choice([-4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 8]) * offset_step
        elif isinstance(ans_val, float):
            cand = round(ans_val + rng.choice([-1.5, -0.5, 0.5, 1.5, 2.0]) * offset_step, 1)
        else:
            cand = ans_val
        ws = clean_text(fmt(cand))
        if ws != ans_str and ws not in uniq and not ws.startswith("-"):
            uniq.append(ws)
        offset_step += 1

    stem_c = clean_text(stem)
    expl_c = clean_text(expl)
    assert_clean_content(stem_c, "tes2_numerik")
    assert_clean_content(expl_c, "tes2_numerik")
    opts, ans_key = shuffle_4_options(rng, ans_str, uniq[:3], "tes2_numerik")
    return {
        "section_code": "potensi",
        "sub_category": "numerik",
        "competency_tag": "numerik",
        "question_type": "mcq",
        "stem": stem_c,
        "svg_spec_json": None,
        "options": opts,
        "correct_option": ans_key,
        "option_weights": None,
        "explanation": expl_c,
        "source_ref": "Generator Potensi Tes II Numerik Dasar ProASN 2026",
    }


def generate_tes2_numerik_pool(rng: random.Random) -> list[dict[str, Any]]:
    """
    Generate 5 sets x 30 = 150 unique Tes II Numerik Dasar items (4 options A-D):
      - 12 simple number sequences per set (60 total)
      - 10 fast integer / clean percent / simple fraction / 1-decimal arithmetic per set (50 total)
      - 8 concise 1-sentence <=25-word practical ratio/rate problems per set (40 total)
    """
    seen_stems: set[str] = set()
    sets: list[list[dict[str, Any]]] = [[] for _ in range(5)]

    # 1. 60 number sequences
    seq_items: list[dict[str, Any]] = []
    attempts = 0
    while len(seq_items) < 60 and attempts < 5000:
        attempts += 1
        pat = attempts % 4
        if pat == 0:
            # Constant step arithmetic
            a0 = rng.randint(4, 35)
            d = rng.randint(3, 14)
            seq = [a0 + i * d for i in range(6)]
            ans = seq[-1]
            shown = ", ".join(str(x) for x in seq[:-1])
            stem = f"Tentukan bilangan berikutnya pada deret: {shown}, ..."
            expl = f"Setiap suku bertambah +{d}, sehingga {seq[-2]} + {d} = {ans}."
            wrongs = [ans + d, ans - 2, ans + 2, ans - d]
        elif pat == 1:
            # Progressive step +k, +2k or +d0 + step*i
            a0 = rng.randint(2, 20)
            d0 = rng.randint(2, 6)
            step = rng.randint(2, 4)
            seq = [a0]
            cur = d0
            for _ in range(5):
                seq.append(seq[-1] + cur)
                cur += step
            ans = seq[-1]
            shown = ", ".join(str(x) for x in seq[:-1])
            stem = f"Lanjutkan pola deret angka berikut: {shown}, ..."
            last_diff = cur - step
            expl = f"Selisih antar suku naik +{step} setiap langkah; suku ke-6 = {seq[-2]} + {last_diff} = {ans}."
            wrongs = [ans + step, ans - step, ans + 3, ans - 2]
        elif pat == 2:
            # Alternating two tracks
            a0, da = rng.randint(5, 22), rng.randint(3, 8)
            b0, db = rng.randint(50, 95), rng.choice([-4, -3, -2, 2, 3, 4])
            seq = [a0, b0, a0 + da, b0 + db, a0 + 2 * da, b0 + 2 * db, a0 + 3 * da]
            ans = seq[-1]
            shown = ", ".join(str(x) for x in seq[:-1])
            stem = f"Tentukan angka pengisi titik-titik pada deret dua jalur: {shown}, ..."
            expl = f"Suku posisi ganjil naik +{da} ({a0}, {a0+da}, {a0+2*da}, {ans}); suku genap berubah {db:+d}."
            wrongs = [ans + da, ans - da, seq[-2] + db, ans + 2]
        else:
            # Alternating +step then x2 (light)
            a0 = rng.randint(2, 6)
            add_v = rng.randint(2, 5)
            seq = [a0, a0 + add_v, (a0 + add_v) * 2, (a0 + add_v) * 2 + add_v, ((a0 + add_v) * 2 + add_v) * 2]
            ans = seq[-1] + add_v
            shown = ", ".join(str(x) for x in seq)
            stem = f"Lanjutkan deret berpola berikut: {shown}, ..."
            expl = f"Pola bergantian (+{add_v}, lalu x2): langkah akhir {seq[-1]} + {add_v} = {ans}."
            wrongs = [seq[-1] * 2, ans + add_v, ans - 2, ans + 4]

        h = norm_key(stem)
        if h in seen_stems:
            continue
        seen_stems.add(h)
        seq_items.append(_make_numeric_4opt(rng, stem, ans, wrongs, lambda v: str(v), expl))

    # 2. 50 fast integer / clean percent / simple fraction / 1-decimal arithmetic
    arith_items: list[dict[str, Any]] = []
    attempts = 0
    while len(arith_items) < 50 and attempts < 5000:
        attempts += 1
        kind = attempts % 4
        if kind == 0:
            # Clean percent (strict exact integer)
            pct = rng.choice([10, 15, 20, 25, 30, 40, 50, 75])
            base = rng.randint(3, 25) * 20
            if (pct * base) % 100 != 0:
                continue
            ans = (pct * base) // 100
            stem = f"Berapakah hasil dari {pct}% x {base}?"
            expl = f"{pct}% dari {base} = ({pct}/100) x {base} = {ans}."
            wrongs = [ans + 5, max(1, ans - 5), ans + 10]
            fmt = lambda v: str(v)
        elif kind == 1:
            # Integer arithmetic expression (two-step mental calculation)
            a = rng.randint(12, 48)
            b = rng.randint(11, 35)
            c = rng.randint(4, 15)
            ans = a + b * c if attempts % 2 == 0 else (a + b) * 2 - c
            if attempts % 2 == 0:
                stem = f"Hitung nilai tepat dari: {a} + {b} x {c} = ..."
                expl = f"Dahulukan perkalian: {b} x {c} = {b*c}, lalu {a} + {b*c} = {ans}."
                wrongs = [(a + b) * c, ans + c, max(1, ans - c)]
            else:
                stem = f"Hitung nilai tepat dari: ({a} + {b}) x 2 - {c} = ..."
                expl = f"({a} + {b}) = {a+b}, dikali 2 menjadi {(a+b)*2}, dikurangi {c} = {ans}."
                wrongs = [ans + 4, max(1, ans - 4), a + b * 2 - c]
            fmt = lambda v: str(v)
        elif kind == 2:
            # Simple fraction addition with clean denominator
            d1, d2 = rng.choice([(2, 4), (3, 6), (2, 6), (4, 8), (5, 10), (3, 9)])
            n1 = rng.randint(1, d1 - 1)
            n2 = rng.randint(1, d2 - 1)
            f_ans = Fraction(n1, d1) + Fraction(n2, d2)
            # Keep result < 2 and clean denominator
            if f_ans.denominator == 1:
                continue
            stem = f"Hasil penjumlahan pecahan {n1}/{d1} + {n2}/{d2} dalam bentuk paling sederhana adalah ..."
            expl = f"{n1}/{d1} + {n2}/{d2} = {f_ans.numerator}/{f_ans.denominator}."
            ans_str = f"{f_ans.numerator}/{f_ans.denominator}"
            d_cand1 = Fraction(f_ans.numerator + 1, f_ans.denominator)
            d_cand2 = Fraction(max(1, f_ans.numerator - 1), f_ans.denominator)
            d_cand3 = Fraction(n1 + n2, d1 + d2)
            wrongs_s = []
            for fc in (d_cand1, d_cand2, d_cand3):
                fs = f"{fc.numerator}/{fc.denominator}" if fc.denominator != 1 else str(fc.numerator)
                if fs != ans_str and fs not in wrongs_s:
                    wrongs_s.append(fs)
            if len(wrongs_s) < 3:
                continue
            h = norm_key(stem)
            if h in seen_stems:
                continue
            seen_stems.add(h)
            opts, ans_key = shuffle_4_options(rng, ans_str, wrongs_s[:3], "tes2_frac")
            arith_items.append({
                "section_code": "potensi",
                "sub_category": "numerik",
                "competency_tag": "numerik",
                "question_type": "mcq",
                "stem": clean_text(stem),
                "svg_spec_json": None,
                "options": opts,
                "correct_option": ans_key,
                "option_weights": None,
                "explanation": clean_text(expl),
                "source_ref": "Generator Potensi Tes II Numerik Dasar ProASN 2026",
            })
            continue
        else:
            # 1-decimal arithmetic (no heavy multi-digit multiplication)
            a = rng.randint(12, 65) / 2.0  # steps of 0.5
            b = rng.randint(4, 24) / 2.0
            ans = round(a + b, 1)
            stem = f"Hitung hasil penjumlahan desimal berikut: {a:.1f} + {b:.1f} = ..."
            expl = f"{a:.1f} + {b:.1f} = {ans:.1f}."
            wrongs = [round(ans + 0.5, 1), round(max(0.5, ans - 0.5), 1), round(ans + 1.5, 1)]
            fmt = lambda v: f"{v:.1f}"

        h = norm_key(stem)
        if h in seen_stems:
            continue
        seen_stems.add(h)
        arith_items.append(_make_numeric_4opt(rng, stem, ans, wrongs, fmt, expl))

    # 3. 40 short practical 1-sentence problems (<= 25 words)
    ratio_items: list[dict[str, Any]] = []
    attempts = 0
    while len(ratio_items) < 40 and attempts < 5000:
        attempts += 1
        kind = attempts % 4
        if kind == 0:
            rate = rng.randint(8, 25)
            hrs = rng.randint(2, 8)
            ans = rate * hrs
            stem = f"Seorang petugas memverifikasi {rate} berkas per jam. Berapa total berkas yang selesai dalam {hrs} jam?"
            expl = f"Total berkas = {rate} x {hrs} = {ans} berkas."
            wrongs = [ans + rate, max(2, ans - rate), ans + 6]
            fmt = lambda v: f"{v} berkas"
        elif kind == 1:
            part = rng.randint(2, 9) * 5
            whole = rng.choice([50, 100, 200])
            if part >= whole or (part * 100) % whole != 0:
                continue
            ans = (part * 100) // whole
            stem = f"Dari {whole} peserta bimbingan teknis, sebanyak {part} orang hadir tepat waktu. Persentase kehadirannya adalah ..."
            expl = f"({part} / {whole}) x 100% = {ans}%."
            wrongs = [ans + 5, max(5, ans - 5), ans + 10]
            fmt = lambda v: f"{v}%"
        elif kind == 2:
            a_ratio = rng.randint(2, 5)
            b_ratio = a_ratio + rng.randint(1, 4)
            unit = rng.randint(4, 15)
            total = (a_ratio + b_ratio) * unit
            ans = a_ratio * unit
            stem = f"Rasio anggaran operasional terhadap pemeliharaan adalah {a_ratio} : {b_ratio} dengan total Rp {total} juta. Berapa bagian anggaran operasional?"
            expl = f"Bagian operasional = ({a_ratio} / {a_ratio + b_ratio}) x {total} juta = Rp {ans} juta."
            wrongs = [b_ratio * unit, ans + unit, max(2, ans - unit)]
            fmt = lambda v: f"Rp {v} juta"
        else:
            d_km = rng.choice([60, 90, 120, 150, 180, 240])
            spd = rng.choice([30, 40, 45, 60])
            if d_km % spd != 0:
                continue
            ans = d_km // spd
            stem = f"Mobil dinas menempuh perjalanan {d_km} km dengan kecepatan rata-rata {spd} km/jam. Berapa waktu tempuhnya?"
            expl = f"Waktu = {d_km} / {spd} = {ans} jam."
            wrongs = [ans + 1, max(1, ans + 2), max(1, ans - 1 if ans > 1 else ans + 3)]
            fmt = lambda v: f"{v} jam"

        if len(stem.split()) > 25:
            raise ValueError(f"Word problem too long (>25 words): {stem}")
        h = norm_key(stem)
        if h in seen_stems:
            continue
        seen_stems.add(h)
        ratio_items.append(_make_numeric_4opt(rng, stem, ans, wrongs, fmt, expl))

    # Allocate cleanly 12 seq + 10 arith + 8 ratio = 30 per set
    for s_idx in range(5):
        sets[s_idx].extend(seq_items[s_idx * 12 : (s_idx + 1) * 12])
        sets[s_idx].extend(arith_items[s_idx * 10 : (s_idx + 1) * 10])
        sets[s_idx].extend(ratio_items[s_idx * 8 : (s_idx + 1) * 8])
        rng.shuffle(sets[s_idx])
        assert len(sets[s_idx]) == 30

    out: list[dict[str, Any]] = []
    for s in sets:
        out.extend(s)
    assert len(out) == 150
    return out


def _fmt_comma(val_str: str) -> str:
    return val_str.replace(".", ",")


def generate_tes3_komparasi_pool(rng: random.Random) -> list[dict[str, Any]]:
    """
    Generate 5 sets x 150 = 750 unique Tes III Speed Comparison items:
      - Exactly 2 options: A and B ('Pilih nilai yang LEBIH BESAR:')
      - sub_category = 'komparasi_angka'
      - Exact Fraction arithmetic check guarantees val(A) != val(B)
      - 6 types x 25 per set = 150 per set (~50% A larger, ~50% B larger)
    """
    sets: list[list[dict[str, Any]]] = [[] for _ in range(5)]
    seen_pairs: set[tuple[str, str]] = set()

    for s_idx in range(5):
        buckets: list[list[dict[str, Any]]] = [[] for _ in range(6)]
        attempts = 0
        while any(len(b) < 25 for b in buckets) and attempts < 60000:
            attempts += 1
            kind = attempts % 6
            if len(buckets[kind]) >= 25:
                continue

            if kind == 0:
                # Type 0: Multi-digit integer near-match (e.g., 8.472 vs 8.427, 14.509 vs 14.590)
                base_k = rng.randint(1, 29)
                a_r = rng.randint(10, 98)
                b_r = rng.randint(0, 9)
                n1 = base_k * 1000 + a_r * 10 + b_r
                # swap last two digits or +/- small delta
                d1 = (n1 // 10) % 10
                d0 = n1 % 10
                if attempts % 2 == 0 and d1 != d0:
                    n2 = (n1 // 100) * 100 + d0 * 10 + d1
                else:
                    n2 = n1 + rng.choice([-18, -9, -11, 9, 11, 18])
                if n2 <= 0 or n1 == n2:
                    continue
                e1 = f"{n1:,}".replace(",", ".")
                e2 = f"{n2:,}".replace(",", ".")
                v1, v2 = Fraction(n1), Fraction(n2)
                expl = f"{e1} dibanding {e2}."

            elif kind == 1:
                # Type 1: Thin decimals (<= 3 decimal digits, very natural speed check)
                whole = rng.randint(0, 19)
                tenths = rng.randint(1, 9)
                d2 = rng.randint(1, 9)
                v_a = Fraction(whole) + Fraction(tenths, 10) + Fraction(d2, 100)
                variant = rng.choice([Fraction(1, 100), Fraction(-1, 100), Fraction(2, 1000), Fraction(-2, 1000), Fraction(8, 1000)])
                v_b = v_a + variant
                if v_b <= 0 or v_a == v_b:
                    continue
                def fmt_dec(fr: Fraction) -> str:
                    num = fr * 1000
                    val_int = int(num)
                    s = f"{val_int // 1000},{val_int % 1000:03d}"
                    return s.rstrip("0").rstrip(",")
                e1, e2 = fmt_dec(v_a), fmt_dec(v_b)
                if e1 == e2:
                    continue
                v1, v2 = v_a, v_b
                expl = f"Bandingkan desimal per posisi: {e1} vs {e2}."

            elif kind == 2:
                # Type 2: Quick add/sub (e.g., 47 + 38 vs 92 - 9)
                a1, a2 = rng.randint(18, 79), rng.randint(12, 48)
                v1 = Fraction(a1 + a2)
                op_r = rng.choice(["+", "-"])
                target = a1 + a2 + rng.choice([-5, -3, -2, -1, 1, 2, 3, 5])
                if target <= 10 or target == a1 + a2:
                    continue
                if op_r == "+":
                    b1 = rng.randint(15, target - 5)
                    b2 = target - b1
                    if b2 <= 5:
                        continue
                    e2 = f"{b1} + {b2}"
                else:
                    b2 = rng.randint(7, 35)
                    b1 = target + b2
                    e2 = f"{b1} - {b2}"
                e1 = f"{a1} + {a2}"
                v2 = Fraction(target)
                expl = f"Kiri = {int(v1)}, sedangkan Kanan = {int(v2)}."

            elif kind == 3:
                # Type 3: Quick multiplication / division (single/two digit)
                a1, a2 = rng.randint(6, 18), rng.randint(4, 15)
                b1, b2 = rng.randint(6, 18), rng.randint(4, 15)
                v1, v2 = Fraction(a1 * a2), Fraction(b1 * b2)
                if v1 == v2 or abs(int(v1 - v2)) > 20:
                    continue
                e1 = f"{a1} x {a2}"
                e2 = f"{b1} x {b2}"
                expl = f"Kiri = {int(v1)}, sedangkan Kanan = {int(v2)}."

            elif kind == 4:
                # Type 4: Integer percent of clean base (e.g. 25% dari 80 vs 20% dari 90)
                p1 = rng.choice([10, 15, 20, 25, 30, 40, 50, 60])
                p2 = rng.choice([10, 15, 20, 25, 30, 40, 50, 60])
                x1 = rng.randint(2, 20) * 20
                x2 = rng.randint(2, 20) * 20
                v1 = Fraction(p1 * x1, 100)
                v2 = Fraction(p2 * x2, 100)
                if v1 == v2 or abs(float(v1 - v2)) > 16:
                    continue
                e1 = f"{p1}% dari {x1}"
                e2 = f"{p2}% dari {x2}"
                expl = f"Kiri = {float(v1):g}, sedangkan Kanan = {float(v2):g}."

            else:
                # Type 5: Small fractions (e.g., 3/4 vs 2/3)
                d1 = rng.randint(3, 12)
                d2 = rng.randint(3, 12)
                if d1 == d2:
                    continue
                n1 = rng.randint(1, d1 - 1)
                n2 = rng.randint(1, d2 - 1)
                v1 = Fraction(n1, d1)
                v2 = Fraction(n2, d2)
                if v1 == v2 or abs(float(v1 - v2)) > 0.25:
                    continue
                e1 = f"{n1}/{d1}"
                e2 = f"{n2}/{d2}"
                expl = f"Perkalian silang: {n1}x{d2}={n1*d2} vs {n2}x{d1}={n2*d1}."

            # Balance side assignment: half flip order
            if len(buckets[kind]) % 2 == 1:
                e1, e2 = e2, e1
                v1, v2 = v2, v1

            pair_key = (e1.lower(), e2.lower())
            rev_key = (e2.lower(), e1.lower())
            if pair_key in seen_pairs or rev_key in seen_pairs:
                continue
            seen_pairs.add(pair_key)

            ans_key = "A" if v1 > v2 else "B"
            larger_expr = e1 if ans_key == "A" else e2
            stem = "Pilih nilai yang LEBIH BESAR:"
            expl_full = f"{expl} Jadi, nilai yang lebih besar adalah {larger_expr}."
            assert_clean_content(stem, "tes3_komparasi")
            assert_clean_content(expl_full, "tes3_komparasi")

            buckets[kind].append({
                "section_code": "potensi",
                "sub_category": "komparasi_angka",
                "competency_tag": "komparasi_angka",
                "question_type": "mcq",
                "stem": clean_text(stem),
                "svg_spec_json": None,
                "options": [
                    {"key": "A", "text": clean_text(e1)},
                    {"key": "B", "text": clean_text(e2)},
                ],
                "correct_option": ans_key,
                "option_weights": None,
                "explanation": clean_text(expl_full),
                "source_ref": "Generator Potensi Tes III Komparasi Cepat ProASN 2026",
            })

        set_items = [item for b in buckets for item in b]
        rng.shuffle(set_items)
        assert len(set_items) == 150, f"Set {s_idx+1} got {len(set_items)}"
        sets[s_idx] = set_items

    out = [it for s in sets for it in s]
    assert len(out) == 750
    return out
