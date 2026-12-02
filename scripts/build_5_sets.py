"""
Build 5 completely distinct ProASN 2026 Tryout Question Sets matching the official BKN proasn.bkn.go.id 16-subtest specification:
  - 15 CAT BKN subtests = 531 items (Potensi 270 + Mansoskul 45 + LitDig 48 + Tripatha 168)
  - 1 ESQ Talent DNA handoff module = 90 statements
  - Total = 621 items per set (363 scorable + 258 profiling) across 5 sets = 3,105 unique items
  - Total duration: 9,120 seconds (152 minutes / ~2.5 hours, within 180-minute SE Kepala BKN No. 6/2026 corridor)

Outputs:
  migrations/seed/seed_meta.sql
  migrations/seed/seed_set_{1..5}_{a..d}.sql  (20 chunked files, ~156 rows/file for safe remote D1 execution)
  scripts/bank_soal_audit.json
"""

from __future__ import annotations

import glob
import json
import os
import random
from typing import Any

from bank_proasn_2026 import assert_clean_content, norm_key
from bank_proasn_2026.figural_engine import (
    generate_tes1_matriks_pool,
    generate_tes4_rotasi_pool,
    generate_tes5_pola_pool,
)
from bank_proasn_2026.litdig_bank import generate_litdig_pools
from bank_proasn_2026.mansoskul_bank import generate_mansoskul_pools
from bank_proasn_2026.numerik_speed import generate_tes2_numerik_pool, generate_tes3_komparasi_pool
from bank_proasn_2026.profiling_bank import generate_talent_dna_pools, generate_tripatha_pools
from bank_proasn_2026.verbal_bank import generate_tes1_verbal_pool

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(SCRIPT_DIR)
SEED_DIR = os.path.join(ROOT_DIR, "migrations", "seed")
AUDIT_PATH = os.path.join(SCRIPT_DIR, "bank_soal_audit.json")

SUBTESTS = [
    ("pot_tes1_matriks", "potensi", "01. Potensi", "Potensi Sub Tes I: Matriks Gambar 3x3 (6 Pilihan A-F)", "Melengkapi potongan gambar yang hilang pada matriks 3x3 dari enam pilihan (A-F).", 20, 840, 1, 1),
    ("pot_tes2_numerik", "potensi", "01. Potensi", "Potensi Sub Tes II: Pola Angka & Numerik Dasar", "Deret angka ringan, operasi hitung cepat, dan rasio praktis singkat.", 30, 720, 1, 2),
    ("pot_tes3_komparasi", "potensi", "01. Potensi", "Potensi Sub Tes III: Kecepatan Perbandingan Angka", "Membandingkan dua nilai (A vs B) dan memilih nilai terbesar secara cepat.", 150, 720, 1, 3),
    ("pot_tes4_rotasi", "potensi", "01. Potensi", "Potensi Sub Tes IV: Figural Rotasi & Pencocokan", "Mencocokkan bentuk bangun yang diputar atau dicerminkan secara akurat.", 30, 480, 1, 4),
    ("pot_tes5_pola", "potensi", "01. Potensi", "Potensi Sub Tes V: Pola Visual & Penalaran Verbal-Logis", "Deret pola visual ringan, klasifikasi gambar, sinonim/antonim KBBI, analogi, dan silogisme.", 40, 600, 1, 5),
    ("mansoskul_soskultural", "mansoskul", "02. Kompetensi Manajerial & Sosial Kultural", "Mansoskul Sub Tes I: Sosial Kultural (Perekat Bangsa)", "Studi kasus SJT keberagaman, empati lintas budaya, mediasi konflik, dan netralitas ASN (3 opsi terkalibrasi).", 9, 480, 1, 6),
    ("mansoskul_manajerial", "mansoskul", "02. Kompetensi Manajerial & Sosial Kultural", "Mansoskul Sub Tes II: Manajerial (8 Kompetensi)", "Studi kasus SJT 8 kompetensi manajerial PermenPANRB 38/2017 dengan 3 opsi solusi terkalibrasi.", 36, 1860, 1, 7),
    ("litdig_skills", "literasi_digital", "03. Literasi Digital", "Literasi Digital Sub Tes I: Kecakapan Digital (Digital Skills)", "SPBE, Satu Data Indonesia, alat kolaborasi cloud, dan pemanfaatan AI terverifikasi.", 12, 360, 1, 8),
    ("litdig_culture", "literasi_digital", "03. Literasi Digital", "Literasi Digital Sub Tes II: Budaya Digital (Digital Culture)", "Pengamalan nilai Pancasila dan Bhinneka Tunggal Ika dalam budaya kerja digital.", 12, 360, 1, 9),
    ("litdig_ethics", "literasi_digital", "03. Literasi Digital", "Literasi Digital Sub Tes III: Etika Digital (Digital Ethics)", "Netiket, netralitas medsos ASN, hak kekayaan intelektual, dan anti-doxing.", 12, 360, 1, 10),
    ("litdig_safety", "literasi_digital", "03. Literasi Digital", "Literasi Digital Sub Tes IV: Keamanan Digital (Digital Safety)", "Pelindungan Data Pribadi (UU PDP 27/2022), anti-phishing, MFA/2FA, dan CSIRT.", 12, 360, 1, 11),
    ("tripatha_aktivitas", "tripatha", "04. Tripatha Karir", "Tripatha Sub Tes I: Minat Aktivitas Kerja", "Pemetaan kesesuaian minat aktivitas harian lintas 6 dimensi Holland RIASEC (8x6).", 48, 300, 0, 12),
    ("tripatha_keterampilan", "tripatha", "04. Tripatha Karir", "Tripatha Sub Tes II: Kemampuan & Keterampilan Diri", "Pemetaan kecakapan teknis, analitis, kreatif, sosial, kepemimpinan, dan tata kelola (8x6).", 48, 300, 0, 13),
    ("tripatha_pekerjaan", "tripatha", "04. Tripatha Karir", "Tripatha Sub Tes III: Minat Bidang Pekerjaan", "Pemetaan ketertarikan peran jabatan dan jalur karier ASN lintas RIASEC (10x6).", 60, 360, 0, 14),
    ("tripatha_karakter", "tripatha", "04. Tripatha Karir", "Tripatha Sub Tes IV: Estimasi & Karakteristik Diri", "Penilaian diri ringkas kecenderungan karakter alami bekerja (2x6 RIASEC).", 12, 120, 0, 15),
    ("talent_dna", "talent_dna", "05. Talent DNA (ESQ)", "Talent DNA: 45 Talenta (3 Progres x 30 Pernyataan)", "Handoff 90 pernyataan skala slider 0%-100% memetakan 45 talenta alami Drive, Network, dan Action.", 90, 900, 0, 16),
]

EXAM_SETS = [
    ("set_1", "A", "Paket Simulasi A - Standar Resmi BKN 2026", "531 Soal CAT BKN (15 Subtes) + 90 Pernyataan Talent DNA = 621 Butir | 152 Menit", "Paket perdana selaras proasn.bkn.go.id: 270 Potensi (Matriks 3x3 6-pilihan, Numerik, 150 Komparasi A vs B, Rotasi, Pola+Verbal), 45 SJT Mansoskul (9+36), 48 Literasi Digital 4 Pilar, 168 Tripatha (48-48-60-12), dan 90 slider Talent DNA.", 621, 9120, "Standar BKN 2026", 1),
    ("set_2", "B", "Paket Simulasi B - Ketahanan Kecepatan & Kasus", "531 Soal CAT BKN (15 Subtes) + 90 Pernyataan Talent DNA = 621 Butir | 152 Menit", "Paket variasi kedua dengan 150 pasangan komparasi angka baru, Matriks 3x3 baru, kasus SJT koordinasi lintas unit (9+36), keamanan UU PDP, serta refleksi talenta.", 621, 9120, "Standar BKN 2026", 2),
    ("set_3", "C", "Paket Simulasi C - Kebijakan & Transformasi Digital", "531 Soal CAT BKN (15 Subtes) + 90 Pernyataan Talent DNA = 621 Butir | 152 Menit", "Paket ketiga menekankan pengambilan keputusan terukur, pelayanan publik inklusif, tata kelola SPBE, dan ketelitian figural spasial.", 621, 9120, "Menengah", 3),
    ("set_4", "D", "Paket Simulasi D - Daya Tahan Fokus Tinggi", "531 Soal CAT BKN (15 Subtes) + 90 Pernyataan Talent DNA = 621 Butir | 152 Menit", "Paket keempat melatih konsistensi tempo cepat perpindahan 15 subtes CAT BKN + handoff Talent DNA selama 152 menit menuju kesiapan optimal.", 621, 9120, "Menengah-Tinggi", 4),
    ("set_5", "E", "Paket Simulasi E - Pemantapan Akhir ProASN", "531 Soal CAT BKN (15 Subtes) + 90 Pernyataan Talent DNA = 621 Butir | 152 Menit", "Paket pamungkas berintensitas penuh dengan set butir unik lengkap guna mengukur kesiapan akhir JPM dan 9-Box Talenta BKN 2026.", 621, 9120, "Pemantapan Penuh", 5),
]


def sql_str(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def main() -> None:
    os.makedirs(SEED_DIR, exist_ok=True)
    rng = random.Random(20261202)

    for stale in glob.glob(os.path.join(SEED_DIR, "seed_set_*.sql")):
        os.remove(stale)

    tes1_matriks = generate_tes1_matriks_pool(rng)    # 100 (5 x 20, 6 options A-F)
    tes2_numerik = generate_tes2_numerik_pool(rng)    # 150 (5 x 30)
    tes3_komparasi = generate_tes3_komparasi_pool(rng)# 750 (5 x 150)
    tes4_rotasi = generate_tes4_rotasi_pool(rng)      # 150 (5 x 30)
    tes5_visual = generate_tes5_pola_pool(rng)        # 100 (5 x 20 visual)
    tes5_verbal = generate_tes1_verbal_pool(rng)      # 100 (5 x 20 verbal/logis)
    man_sets, sos_sets = generate_mansoskul_pools(rng)# 180 + 45
    litdig_sets = generate_litdig_pools(rng)          # 4 x (5 x 12) = 240
    tripatha_sets = generate_tripatha_pools(rng)      # 5 x (48+48+60+12) = 840
    dna_sets = generate_talent_dna_pools(rng)         # 5 x 90 = 450

    assert len(SUBTESTS) == 16
    assert sum(st[5] for st in SUBTESTS[:15]) == 531
    assert sum(st[5] for st in SUBTESTS) == 621
    assert sum(st[6] for st in SUBTESTS) == 9120

    meta_lines = [
        "-- Metadata: 5 Exam Sets and 16 Official ProASN 2026 Subtests (531 CAT + 90 Talent DNA = 621 items / 9,120 sec = 152 min)",
        "UPDATE attempts SET status = 'abandoned' WHERE status = 'active';",
        "DELETE FROM attempts WHERE user_id IN (SELECT id FROM users WHERE username LIKE 'qa_%');",
        "DELETE FROM users WHERE username LIKE 'qa_%';",
        "DELETE FROM questions;",
        "DELETE FROM subtests;",
        "DELETE FROM exam_sets;",
    ]
    for s in EXAM_SETS:
        assert_clean_content(s[2], "exam_set_title")
        assert_clean_content(s[4], "exam_set_desc")
        meta_lines.append(
            "INSERT INTO exam_sets (id, code, title, subtitle, description, total_questions, total_duration_sec, difficulty_label, sort_order) VALUES ("
            f"{sql_str(s[0])}, {sql_str(s[1])}, {sql_str(s[2])}, {sql_str(s[3])}, {sql_str(s[4])}, {s[5]}, {s[6]}, {sql_str(s[7])}, {s[8]});"
        )
    for st in SUBTESTS:
        assert_clean_content(st[3], "subtest_title")
        assert_clean_content(st[4], "subtest_desc")
        meta_lines.append(
            "INSERT INTO subtests (id, section_code, section_title, title, description, question_count, duration_sec, is_scorable, sort_order) VALUES ("
            f"{sql_str(st[0])}, {sql_str(st[1])}, {sql_str(st[2])}, {sql_str(st[3])}, {sql_str(st[4])}, {st[5]}, {st[6]}, {st[7]}, {st[8]});"
        )
    with open(os.path.join(SEED_DIR, "seed_meta.sql"), "w", encoding="utf-8") as f:
        f.write("\n".join(meta_lines) + "\n")

    audit: dict[str, Any] = {
        "schema": "official_bkn_2026_proasn_16_subtests",
        "sets": {},
        "total_questions": 0,
        "cat_bkn_per_set": 531,
        "talent_dna_per_set": 90,
        "scorable_per_set": 363,
        "profiling_per_set": 258,
        "duration_sec_per_set": 9120,
        "unique_stems": 0,
    }
    global_stems: set[str] = set()

    for s_idx in range(1, 6):
        set_id = f"set_{s_idx}"
        i0 = s_idx - 1
        tes5_combined = tes5_visual[i0 * 20 : (i0 + 1) * 20] + tes5_verbal[i0 * 20 : (i0 + 1) * 20]
        rng.shuffle(tes5_combined)
        set_batches: dict[str, list[dict[str, Any]]] = {
            "pot_tes1_matriks": tes1_matriks[i0 * 20 : (i0 + 1) * 20],
            "pot_tes2_numerik": tes2_numerik[i0 * 30 : (i0 + 1) * 30],
            "pot_tes3_komparasi": tes3_komparasi[i0 * 150 : (i0 + 1) * 150],
            "pot_tes4_rotasi": tes4_rotasi[i0 * 30 : (i0 + 1) * 30],
            "pot_tes5_pola": tes5_combined,
            "mansoskul_soskultural": sos_sets[i0],
            "mansoskul_manajerial": man_sets[i0],
            "litdig_skills": litdig_sets["digital_skills"][i0],
            "litdig_culture": litdig_sets["digital_culture"][i0],
            "litdig_ethics": litdig_sets["digital_ethics"][i0],
            "litdig_safety": litdig_sets["digital_safety"][i0],
            "tripatha_aktivitas": tripatha_sets[set_id]["tripatha_aktivitas"],
            "tripatha_keterampilan": tripatha_sets[set_id]["tripatha_keterampilan"],
            "tripatha_pekerjaan": tripatha_sets[set_id]["tripatha_pekerjaan"],
            "tripatha_karakter": tripatha_sets[set_id]["tripatha_karakter"],
            "talent_dna": dna_sets[set_id],
        }

        set_rows: list[str] = []
        sub_counts: dict[str, int] = {}

        for st in SUBTESTS:
            sub_id = st[0]
            expected_cnt = st[5]
            batch = set_batches[sub_id]
            assert len(batch) == expected_cnt, f"{set_id} {sub_id}: got {len(batch)} != {expected_cnt}"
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

        chunk_size = 156
        for ch_i in range(0, len(set_rows), chunk_size):
            suffix = chr(ord("a") + ch_i // chunk_size)
            out_file = os.path.join(SEED_DIR, f"seed_{set_id}_{suffix}.sql")
            with open(out_file, "w", encoding="utf-8") as f:
                f.write("\n".join(set_rows[ch_i : ch_i + chunk_size]) + "\n")

        total_in_set = sum(sub_counts.values())
        assert total_in_set == 621, f"{set_id} total {total_in_set} != 621"
        audit["sets"][set_id] = {"total": total_in_set, "subtests": sub_counts}
        audit["total_questions"] += total_in_set

    audit["unique_stems"] = len(global_stems)
    with open(AUDIT_PATH, "w", encoding="utf-8") as f:
        json.dump(audit, f, indent=2)

    print("BUILD COMPLETE:", json.dumps(audit, indent=2))


if __name__ == "__main__":
    main()
