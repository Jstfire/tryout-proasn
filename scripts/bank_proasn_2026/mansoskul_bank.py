"""Assemble 225 calibrated 3-option SJT Mansoskul cases (5 sets x [36 Manajerial + 9 Soskultural])."""

from __future__ import annotations

from collections import defaultdict
import random
from typing import Any

from . import assert_clean_content, clean_text, norm_key
from .mansoskul_part1 import MANSOSKUL_PART1
from .mansoskul_part2 import MANSOSKUL_PART2


MANAJERIAL_QUOTA_PER_SET = {
    "integritas": 5,
    "kerjasama": 5,
    "komunikasi": 4,
    "orientasi_hasil": 5,
    "pelayanan_publik": 5,
    "pengembangan_diri": 4,
    "mengelola_perubahan": 4,
    "pengambilan_keputusan": 4,
}


def generate_mansoskul_pools(rng: random.Random) -> tuple[list[list[dict[str, Any]]], list[list[dict[str, Any]]]]:
    """
    Returns (manajerial_sets[5], soskultural_sets[5]):
      - Each manajerial_sets[i] has 36 calibrated 3-option SJT items ({3, 2, 1}) matching 8 competencies [5,5,4,5,5,4,4,4].
      - Each soskultural_sets[i] has 9 calibrated 3-option SJT items ({3, 2, 1}) for perekat_bangsa.
    """
    raw_all = MANSOSKUL_PART1 + MANSOSKUL_PART2
    by_comp: dict[str, list[tuple[str, str, str, str, str, str, str, str]]] = defaultdict(list)
    seen_stems: set[str] = set()

    for row in raw_all:
        comp, stem, o3, o2, o1, w3, w2, w1 = row
        stem_c = clean_text(stem)
        if len(stem_c) < 110:
            raise ValueError(f"Mansoskul stem < 110 chars ({len(stem_c)}): {stem_c}")
        h = norm_key(stem_c)
        if h in seen_stems:
            raise ValueError(f"Duplicate Mansoskul stem: {stem_c}")
        seen_stems.add(h)
        by_comp[comp].append(row)

    for comp, quota in MANAJERIAL_QUOTA_PER_SET.items():
        if len(by_comp[comp]) != quota * 5:
            raise ValueError(f"{comp}: expected {quota * 5}, got {len(by_comp[comp])}")
    if len(by_comp["perekat_bangsa"]) != 45:
        raise ValueError(f"perekat_bangsa: expected 45, got {len(by_comp['perekat_bangsa'])}")

    def make_item(row: tuple[str, str, str, str, str, str, str, str]) -> dict[str, Any]:
        comp, stem, o3, o2, o1, w3, w2, w1 = row
        stem_c = clean_text(stem)
        tagged = [
            (3, clean_text(o3), clean_text(w3)),
            (2, clean_text(o2), clean_text(w2)),
            (1, clean_text(o1), clean_text(w1)),
        ]
        assert_clean_content(stem_c, f"sjt_{comp}")
        for _, txt, why in tagged:
            assert_clean_content(txt, f"sjt_{comp}")
            assert_clean_content(why, f"sjt_{comp}")
        if len({t[1].lower() for t in tagged}) != 3:
            raise ValueError(f"Duplicate options in SJT {comp}: {stem_c}")

        rng.shuffle(tagged)
        keys = ["A", "B", "C"]
        options = []
        weights: dict[str, int] = {}
        best_key = "A"
        expl_parts: dict[int, str] = {}
        for idx, (wt, txt, why) in enumerate(tagged):
            k = keys[idx]
            options.append({"key": k, "text": txt})
            weights[k] = wt
            if wt == 3:
                best_key = k
            expl_parts[wt] = (
                f"Pilihan Optimal (Bobot 3): {why}"
                if wt == 3
                else f"Alternatif Parsial (Bobot 2): {why}"
                if wt == 2
                else f"Kurang Tepat (Bobot 1): {why}"
            )

        explanation = f"{expl_parts[3]} {expl_parts[2]} {expl_parts[1]}"
        assert_clean_content(explanation, f"sjt_expl_{comp}")
        return {
            "section_code": "mansoskul",
            "sub_category": comp,
            "competency_tag": comp,
            "question_type": "sjt",
            "stem": stem_c,
            "svg_spec_json": None,
            "options": options,
            "correct_option": best_key,
            "option_weights": weights,
            "explanation": explanation,
            "source_ref": "Bank Kasus SJT Mansoskul PermenPANRB 38/2017 ProASN 2026",
        }

    man_sets: list[list[dict[str, Any]]] = [[] for _ in range(5)]
    sos_sets: list[list[dict[str, Any]]] = [[] for _ in range(5)]

    for comp, rows in by_comp.items():
        rng.shuffle(rows)
        if comp == "perekat_bangsa":
            for s_idx in range(5):
                for r in rows[s_idx * 9 : (s_idx + 1) * 9]:
                    sos_sets[s_idx].append(make_item(r))
        else:
            quota = MANAJERIAL_QUOTA_PER_SET[comp]
            for s_idx in range(5):
                for r in rows[s_idx * quota : (s_idx + 1) * quota]:
                    man_sets[s_idx].append(make_item(r))

    for s_idx in range(5):
        rng.shuffle(man_sets[s_idx])
        rng.shuffle(sos_sets[s_idx])
        assert len(man_sets[s_idx]) == 36
        assert len(sos_sets[s_idx]) == 9

    return man_sets, sos_sets
