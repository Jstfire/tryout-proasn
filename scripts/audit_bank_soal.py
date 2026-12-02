"""
Gate 1 Independent Forensic Audit of Seeded Bank Soal (All Official 2026 ProASN Invariants):
Loads migrations/0001_init.sql + migrations/seed/seed_meta.sql + all seed_set_*.sql
into an in-memory SQLite DB with PRAGMA foreign_keys = ON and independently verifies:
  - 5 sets x 621 items = 3,105 questions (531 CAT BKN in 15 subtests + 90 Talent DNA), 9,120s
  - Independent deductive rule verification for all 100 6-option 3x3 Matrix items (pot_tes1_matriks)
  - Independent math/sequence recomputation for all 150 Tes II Numerik items (pot_tes2_numerik)
  - Independent Fraction comparison for all 750 Tes III Komparasi items (pot_tes3_komparasi)
  - Dihedral D4 silhouette uniqueness for all 150 Tes IV Rotasi & 100 Tes V Figural Pola items
  - Pure SJT grading, exact counts, clean options, 0 TWK, 0 BPS jargon, 0 placeholders
"""

from __future__ import annotations

from collections import Counter, defaultdict
from decimal import Decimal
from fractions import Fraction
import glob
import json
import os
import re
import sqlite3
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
INIT_SQL = os.path.join(ROOT_DIR, "migrations", "0001_init.sql")
META_SQL = os.path.join(ROOT_DIR, "migrations", "seed", "seed_meta.sql")
SET_GLOB = os.path.join(ROOT_DIR, "migrations", "seed", "seed_set_*.sql")

TWK_REGEX = re.compile(
    r"(\buud\s*1945\b|\bpreambule\b|\bamandemen\b|\bppki\b|\bbpupki\b|\bkerajaan\b|\bgrasi\b|(?:\d)\s*log\b)",
    re.IGNORECASE,
)
BPS_REGEX = re.compile(
    r"\b(bps|susenas|sakernas|wilkerstat|fasih|statistisi|kbli|kbji|blok sensus|sls|pml|ppl|pencacah)\b",
    re.IGNORECASE,
)


def eval_komparasi_expr(expr: str) -> Fraction:
    s = expr.strip()
    if "% dari " in s:
        p, base = s.split("% dari ", 1)
        return Fraction(int(p.strip()), 100) * Fraction(int(base.strip()))
    if " + " in s:
        a, b = s.split(" + ", 1)
        return Fraction(int(a.strip())) + Fraction(int(b.strip()))
    if " - " in s:
        a, b = s.split(" - ", 1)
        return Fraction(int(a.strip())) - Fraction(int(b.strip()))
    if " x " in s:
        a, b = s.split(" x ", 1)
        return Fraction(int(a.strip())) * Fraction(int(b.strip()))
    if "/" in s:
        n, d = s.split("/", 1)
        return Fraction(int(n.strip()), int(d.strip()))
    if "," in s:
        return Fraction(s.replace(".", "").replace(",", "."))
    return Fraction(int(s.replace(".", "")))


def dihedral_sig(rot: int, flip_x: bool, flip_y: bool) -> tuple[int, bool]:
    if flip_x and flip_y:
        rot = (rot + 180) % 360
        flip_x = False
    elif flip_y:
        rot = (rot + 180) % 360
        flip_x = True
    return (rot % 360, bool(flip_x))


def motif_sig(sp: dict) -> tuple:
    r, fx = dihedral_sig(int(sp["rot"]), bool(sp["flipX"]), bool(sp.get("flipY", False)))
    return (sp["shape"], r, fx, sp["accent"], sp["fill"], sp["color"], int(sp.get("count", 1)))


def verify_tes1_matriks_item(qid: str, svg_spec: dict, opts: list[dict], correct_option: str) -> str | None:
    if svg_spec.get("kind") != "matrix3":
        return f"{qid} matriks svg_spec.kind != matrix3"
    cells = svg_spec.get("cells") or []
    if len(cells) != 8:
        return f"{qid} matriks cells count != 8 ({len(cells)})"

    c0, c1, c2 = cells[0], cells[1], cells[2]
    r2a, r2b = cells[6], cells[7]
    expected: dict | None = None

    if c0["shape"] != c1["shape"]:
        # Latin shapes per row/col
        missing_shapes = {c0["shape"], c1["shape"], c2["shape"]} - {r2a["shape"], r2b["shape"]}
        if len(missing_shapes) != 1:
            return f"{qid} matriks latin missing shape ambiguous: {missing_shapes}"
        expected = {**r2a, "shape": next(iter(missing_shapes))}
    elif (c1["rot"] - c0["rot"]) % 360 == 90 and (c2["rot"] - c1["rot"]) % 360 == 90:
        expected = {**r2b, "rot": (r2b["rot"] + 90) % 360}
    elif c0["fill"] != c1["fill"] and c1["fill"] != c2["fill"]:
        missing_fills = {"outline", "striped", "solid"} - {r2a["fill"], r2b["fill"]}
        if len(missing_fills) != 1:
            return f"{qid} matriks fill ambiguous: {missing_fills}"
        expected = {**r2a, "fill": next(iter(missing_fills))}
    elif int(c1.get("count", 1)) == int(c0.get("count", 1)) + 1 and int(c2.get("count", 1)) == int(c1.get("count", 1)) + 1:
        expected = {**r2b, "count": int(r2b.get("count", 1)) + 1}
    else:
        return f"{qid} matriks unrecognized rule in row 0: {c0}, {c1}, {c2}"

    opt_by_key = {o["key"]: o for o in opts}
    chosen_opt = opt_by_key.get(correct_option)
    if not chosen_opt:
        return f"{qid} matriks missing correct_option {correct_option}"
    if motif_sig(chosen_opt["svgSpec"]) != motif_sig(expected):
        return f"{qid} matriks wrong key: expected {motif_sig(expected)}, got {motif_sig(chosen_opt['svgSpec'])}"
    return None


def verify_tes2_numerik_item(qid: str, stem: str, opts: list[dict], correct_option: str) -> str | None:
    ans_map = {o["key"]: o["text"] for o in opts}
    chosen = ans_map.get(correct_option)
    if not chosen:
        return f"{qid} missing correct option {correct_option}"

    expected: str | None = None

    m = re.search(r":\s*([\d,\s-]+),\s*\.\.\.$", stem)
    if m:
        nums = [int(x.strip()) for x in m.group(1).split(",")]
        diffs = [nums[i + 1] - nums[i] for i in range(len(nums) - 1)]
        if len(set(diffs)) == 1:
            expected = str(nums[-1] + diffs[0])
        elif len(diffs) >= 3 and len({diffs[i + 1] - diffs[i] for i in range(len(diffs) - 1)}) == 1:
            step = diffs[1] - diffs[0]
            expected = str(nums[-1] + diffs[-1] + step)
        elif len(nums) == 6 and (nums[4] - nums[2]) == (nums[2] - nums[0]) and (nums[5] - nums[3]) == (nums[3] - nums[1]):
            expected = str(nums[4] + (nums[2] - nums[0]))
        elif len(nums) == 5 and nums[2] == nums[1] * 2 and nums[4] == nums[3] * 2 and (nums[1] - nums[0]) == (nums[3] - nums[2]):
            expected = str(nums[4] + (nums[1] - nums[0]))
        else:
            return f"{qid} unrecognized sequence in stem: {stem}"
    elif (m := re.search(r"(\d+)%\s*x\s*(\d+)\?$", stem)):
        pct, base = int(m.group(1)), int(m.group(2))
        if (pct * base) % 100 != 0:
            return f"{qid} non-integer percentage product: {pct}% x {base}"
        expected = str((pct * base) // 100)
    elif (m := re.search(r":\s*(\d+)\s*\+\s*(\d+)\s*x\s*(\d+)\s*=\s*\.\.\.$", stem)):
        a, b, c = int(m.group(1)), int(m.group(2)), int(m.group(3))
        expected = str(a + b * c)
    elif (m := re.search(r":\s*\((\d+)\s*\+\s*(\d+)\)\s*x\s*2\s*-\s*(\d+)\s*=\s*\.\.\.$", stem)):
        a, b, c = int(m.group(1)), int(m.group(2)), int(m.group(3))
        expected = str((a + b) * 2 - c)
    elif (m := re.search(r"pecahan\s+(\d+)/(\d+)\s*\+\s*(\d+)/(\d+)", stem)):
        fr = Fraction(int(m.group(1)), int(m.group(2))) + Fraction(int(m.group(3)), int(m.group(4)))
        expected = f"{fr.numerator}/{fr.denominator}" if fr.denominator != 1 else str(fr.numerator)
    elif (m := re.search(r"desimal berikut:\s*(\d+\.\d+)\s*\+\s*(\d+\.\d+)\s*=", stem)):
        val = Decimal(m.group(1)) + Decimal(m.group(2))
        expected = f"{val:.1f}"
    elif (m := re.search(r"memverifikasi\s+(\d+)\s+berkas per jam.*dalam\s+(\d+)\s+jam\?$", stem)):
        expected = f"{int(m.group(1)) * int(m.group(2))} berkas"
    elif (m := re.search(r"Dari\s+(\d+)\s+peserta bimbingan teknis, sebanyak\s+(\d+)\s+orang hadir", stem)):
        whole, part = int(m.group(1)), int(m.group(2))
        if (part * 100) % whole != 0:
            return f"{qid} non-integer attendance pct: {part}/{whole}"
        expected = f"{(part * 100) // whole}%"
    elif (m := re.search(r"adalah\s+(\d+)\s*:\s*(\d+)\s+dengan total Rp\s+(\d+)\s+juta", stem)):
        a, b, tot = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if tot % (a + b) != 0:
            return f"{qid} non-integer ratio split: {a}:{b} of {tot}"
        expected = f"Rp {(tot // (a + b)) * a} juta"
    elif (m := re.search(r"perjalanan\s+(\d+)\s+km dengan kecepatan rata-rata\s+(\d+)\s+km/jam", stem)):
        d_km, spd = int(m.group(1)), int(m.group(2))
        if d_km % spd != 0:
            return f"{qid} non-integer travel time: {d_km}/{spd}"
        expected = f"{d_km // spd} jam"
    else:
        return f"{qid} unrecognized tes2 numerik stem pattern: {stem}"

    if chosen != expected:
        return f"{qid} tes2 math mismatch: expected {expected!r}, got {chosen!r} (stem={stem})"
    return None


def main() -> None:
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")

    with open(INIT_SQL, encoding="utf-8") as f:
        conn.executescript(f.read())
    with open(META_SQL, encoding="utf-8") as f:
        conn.executescript(f.read())

    seed_files = sorted(glob.glob(SET_GLOB))
    assert len(seed_files) == 20, f"Expected 20 seed_set chunk files, got {len(seed_files)}: {seed_files}"
    for sf in seed_files:
        with open(sf, encoding="utf-8") as f:
            conn.executescript(f.read())

    sets = conn.execute("SELECT * FROM exam_sets ORDER BY sort_order").fetchall()
    subtests = conn.execute("SELECT * FROM subtests ORDER BY sort_order").fetchall()
    q_rows = conn.execute("SELECT * FROM questions").fetchall()

    assert len(sets) == 5, f"Expected 5 exam_sets, got {len(sets)}"
    assert len(subtests) == 16, f"Expected 16 subtests, got {len(subtests)}"
    assert [st["id"] for st in subtests][:7] == [
        "pot_tes1_matriks",
        "pot_tes2_numerik",
        "pot_tes3_komparasi",
        "pot_tes4_rotasi",
        "pot_tes5_pola",
        "mansoskul_soskultural",
        "mansoskul_manajerial",
    ]
    assert sum(st["question_count"] for st in subtests[:15]) == 531
    assert sum(st["question_count"] for st in subtests) == 621
    assert sum(st["duration_sec"] for st in subtests) == 9120
    assert len(q_rows) == 3105, f"Expected 3,105 questions, got {len(q_rows)}"
    for s in sets:
        cnt = conn.execute("SELECT COUNT(*) FROM questions WHERE set_id = ?", (s["id"],)).fetchone()[0]
        assert cnt == 621, f"{s['id']} count {cnt} != 621"
        assert s["total_questions"] == 621 and s["total_duration_sec"] == 9120

    failures: list[str] = []
    seen_full_sigs: set[str] = set()
    mansoskul_comp_counts: dict[str, Counter] = defaultdict(Counter)
    mansoskul_key_dist: Counter = Counter()
    tripatha_dim_counts: dict[tuple[str, str], Counter] = defaultdict(Counter)
    dna_talent_counts: dict[str, Counter] = defaultdict(Counter)
    litdig_pillar_counts: dict[str, Counter] = defaultdict(Counter)
    tes5_subcat_counts: dict[str, Counter] = defaultdict(Counter)

    verified_matriks = 0
    verified_tes2 = 0
    verified_komparasi = 0

    for q in q_rows:
        qid = q["id"]
        opts = json.loads(q["options_json"])
        weights = json.loads(q["option_weights_json"]) if q["option_weights_json"] else None
        stem = q["stem"]
        expl = q["explanation"]

        # Pure ASCII & no placeholders
        for field_name, val in [("stem", stem), ("explanation", expl)] + [(f"opt_{o['key']}", o["text"]) for o in opts]:
            if any(ord(ch) < 32 or ord(ch) > 126 for ch in val):
                failures.append(f"{qid} {field_name} non-ASCII: {val!r}")

        if "jawaban tepat adalah" in expl.lower():
            failures.append(f"{qid} placeholder explanation: {expl!r}")
        if not q["svg_spec_json"] and not any("svgSpec" in o for o in opts):
            texts_norm = [o["text"].strip().lower() for o in opts]
            if len(texts_norm) != len(set(texts_norm)):
                failures.append(f"{qid} duplicate option text: {texts_norm}")

        all_txt = " ".join([stem, expl] + [o["text"] for o in opts])
        if TWK_REGEX.search(all_txt):
            failures.append(f"{qid} TWK/math hit: {TWK_REGEX.search(all_txt).group(0)}")
        if BPS_REGEX.search(all_txt):
            failures.append(f"{qid} BPS jargon hit: {BPS_REGEX.search(all_txt).group(0)}")

        full_sig = json.dumps({"stem": stem, "svg": q["svg_spec_json"], "opts": opts}, sort_keys=True)
        if full_sig in seen_full_sigs:
            failures.append(f"{qid} duplicate full item!")
        seen_full_sigs.add(full_sig)

        if q["subtest_id"] == "pot_tes1_matriks":
            if len(opts) != 6 or [o["key"] for o in opts] != ["A", "B", "C", "D", "E", "F"]:
                failures.append(f"{qid} matriks options != A..F")
            else:
                sigs = [motif_sig(o["svgSpec"]) for o in opts]
                if len(set(sigs)) != 6:
                    failures.append(f"{qid} matriks duplicate D4 silhouette: {sigs}")
                err_m = verify_tes1_matriks_item(qid, json.loads(q["svg_spec_json"]), opts, q["correct_option"])
                if err_m:
                    failures.append(err_m)
                else:
                    verified_matriks += 1

        if q["subtest_id"] == "pot_tes2_numerik":
            if len(opts) != 4 or q["correct_option"] not in {"A", "B", "C", "D"}:
                failures.append(f"{qid} tes2 numerik invalid options/key")
            elif re.search(r"\d+\.\d{2}\s*x\s*\d+\.\d{2}", stem):
                failures.append(f"{qid} heavy 2-digit decimal multiplication in tes2: {stem}")
            else:
                err_n = verify_tes2_numerik_item(qid, stem, opts, q["correct_option"])
                if err_n:
                    failures.append(err_n)
                else:
                    verified_tes2 += 1

        if q["subtest_id"] == "pot_tes3_komparasi":
            if len(opts) != 2 or [o["key"] for o in opts] != ["A", "B"]:
                failures.append(f"{qid} komparasi options invalid: {opts}")
            else:
                va = eval_komparasi_expr(opts[0]["text"])
                vb = eval_komparasi_expr(opts[1]["text"])
                if va == vb:
                    failures.append(f"{qid} equal komparasi values: {opts}")
                expected_ans = "A" if va > vb else "B"
                if q["correct_option"] != expected_ans:
                    failures.append(f"{qid} komparasi wrong key: got {q['correct_option']}, expected {expected_ans} ({va} vs {vb})")
                else:
                    verified_komparasi += 1

        if q["subtest_id"] == "pot_tes4_rotasi" or (q["subtest_id"] == "pot_tes5_pola" and q["question_type"] == "figural"):
            if len(opts) != 4 or q["correct_option"] not in {"A", "B", "C", "D"}:
                failures.append(f"{qid} figural invalid options/key")
            else:
                sigs = [motif_sig(o["svgSpec"]) for o in opts]
                if len(set(sigs)) != 4:
                    failures.append(f"{qid} figural duplicate visual D4 silhouette: {sigs}")

        if q["subtest_id"] == "pot_tes5_pola":
            tes5_subcat_counts[q["set_id"]][q["sub_category"]] += 1

        if q["section_code"] == "mansoskul":
            if len(opts) != 3 or [o["key"] for o in opts] != ["A", "B", "C"]:
                failures.append(f"{qid} mansoskul option count != 3")
            if not weights or set(weights.keys()) != {"A", "B", "C"} or set(weights.values()) != {1, 2, 3}:
                failures.append(f"{qid} mansoskul invalid weights: {weights}")
            elif weights.get(q["correct_option"]) != 3:
                failures.append(f"{qid} mansoskul correct_option weight != 3")
            if len(stem) < 110:
                failures.append(f"{qid} mansoskul stem < 110 chars ({len(stem)})")
            if stem.lower().startswith("apa yang dimaksud") or re.search(r"\bkotak\s+[1-9]\b", stem.lower()) or "permenpan" in stem.lower():
                failures.append(f"{qid} theory/regulation memorization in mansoskul: {stem}")
            mansoskul_comp_counts[q["set_id"]][q["competency_tag"]] += 1
            mansoskul_key_dist[q["correct_option"]] += 1

        if q["section_code"] == "literasi_digital":
            if len(opts) != 4 or q["correct_option"] not in {"A", "B", "C", "D"}:
                failures.append(f"{qid} litdig invalid options/key")
            litdig_pillar_counts[q["set_id"]][q["sub_category"]] += 1

        if q["section_code"] == "tripatha":
            if len(opts) != 2 or not weights or weights.get("B") != "-":
                failures.append(f"{qid} tripatha invalid structure")
            else:
                tripatha_dim_counts[(q["set_id"], q["subtest_id"])][weights["A"]] += 1

        if q["section_code"] == "talent_dna":
            if len(opts) != 5:
                failures.append(f"{qid} talent_dna option count != 5")
            for o in opts:
                if "%" in o["text"]:
                    failures.append(f"{qid} '%' found in talent_dna option text: {o['text']}")
            t_code = q["competency_tag"].split(":")[1]
            dna_talent_counts[q["set_id"]][t_code] += 1

    expected_man = {
        "integritas": 5, "kerjasama": 5, "komunikasi": 4, "orientasi_hasil": 5,
        "pelayanan_publik": 5, "pengembangan_diri": 4, "mengelola_perubahan": 4,
        "pengambilan_keputusan": 4, "perekat_bangsa": 9,
    }
    expected_tripatha = {
        "tripatha_aktivitas": 8,
        "tripatha_keterampilan": 8,
        "tripatha_pekerjaan": 10,
        "tripatha_karakter": 2,
    }
    for s in sets:
        sid = s["id"]
        if dict(tes5_subcat_counts[sid]) != {"figural_pola": 20, "verbal": 20}:
            failures.append(f"{sid} pot_tes5_pola split mismatch: {dict(tes5_subcat_counts[sid])}")
        if dict(mansoskul_comp_counts[sid]) != expected_man:
            failures.append(f"{sid} mansoskul distribution mismatch: {dict(mansoskul_comp_counts[sid])}")
        if dict(litdig_pillar_counts[sid]) != {"digital_skills": 12, "digital_culture": 12, "digital_ethics": 12, "digital_safety": 12}:
            failures.append(f"{sid} litdig pillar distribution mismatch: {dict(litdig_pillar_counts[sid])}")
        if len(dna_talent_counts[sid]) != 45 or any(v != 2 for v in dna_talent_counts[sid].values()):
            failures.append(f"{sid} talent_dna coverage mismatch")
        for tsub, per_dim in expected_tripatha.items():
            if dict(tripatha_dim_counts[(sid, tsub)]) != {d: per_dim for d in "RIASEC"}:
                failures.append(f"{sid} {tsub} RIASEC balance mismatch: {dict(tripatha_dim_counts[(sid, tsub)])}")

    for k in ("A", "B", "C"):
        if mansoskul_key_dist[k] < 55:
            failures.append(f"Mansoskul key distribution skewed: {dict(mansoskul_key_dist)}")

    if verified_matriks != 100:
        failures.append(f"verified_matriks={verified_matriks} != 100")
    if verified_tes2 != 150:
        failures.append(f"verified_tes2={verified_tes2} != 150")
    if verified_komparasi != 750:
        failures.append(f"verified_komparasi={verified_komparasi} != 750")

    if failures:
        print(f"AUDIT FAILED with {len(failures)} violations:")
        for fl in failures[:30]:
            print(" -", fl)
        sys.exit(1)

    print("GATE 1 AUDIT PASSED: 0 violations across 3,105 questions!")
    print(f" - Verified pot_tes1_matriks (3x3, 6-opt A-F): {verified_matriks}/100")
    print(f" - Verified pot_tes2_numerik (math/sequence):  {verified_tes2}/150")
    print(f" - Verified pot_tes3_komparasi (A vs B):       {verified_komparasi}/750")
    print(" - Mansoskul key distribution (A/B/C):", dict(mansoskul_key_dist))
    print(" - Unique full question signatures:", len(seen_full_sigs))


if __name__ == "__main__":
    main()
