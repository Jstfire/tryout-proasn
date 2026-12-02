"""Shared normalization & validation helpers for ProASN 2026 16-subtest bank."""

from __future__ import annotations

import hashlib
import random
import re
from typing import Any


BANNED_TWK_REGEX = re.compile(
    r"(\buud\s*1945\b|\bpreambule\b|\bamandemen\b|\bppki\b|\bbpupki\b|\bkerajaan\b|\bgrasi\b|(?:\d)\s*log\b)",
    re.IGNORECASE,
)

BANNED_BPS_REGEX = re.compile(
    r"\b(bps|susenas|sakernas|wilkerstat|fasih|statistisi|kbli|kbji|blok sensus|sls|pml|ppl|pencacah)\b",
    re.IGNORECASE,
)


def clean_text(s: str) -> str:
    """Normalize punctuation to strict printable ASCII without smart quotes or unicode dashes."""
    s = (
        s.replace("\u2014", "-")
        .replace("\u2013", "-")
        .replace("\u2192", "->")
        .replace("\u2190", "<-")
        .replace("\u2194", "<->")
        .replace("\u2022", "-")
        .replace("\u00b7", "-")
        .replace("\u2026", "...")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u00d7", "x")
        .replace("\u00f7", ":")
        .replace("\u2265", ">=")
        .replace("\u2264", "<=")
    )
    s = re.sub(r"[^\x20-\x7E\n]", " ", s)
    s = re.sub(r"[ \t]+", " ", s).strip()
    return s


def norm_key(text: str) -> str:
    return hashlib.sha1(re.sub(r"[^a-z0-9]", "", text.lower()).encode("utf-8")).hexdigest()[:16]


def assert_clean_content(text: str, ctx: str) -> None:
    cleaned = clean_text(text)
    if cleaned != text:
        raise ValueError(f"Non-ASCII or dirty whitespace in {ctx}: {text!r}")
    m_twk = BANNED_TWK_REGEX.search(cleaned)
    if m_twk:
        raise ValueError(f"Banned TWK/math keyword '{m_twk.group(0)}' in {ctx}: {cleaned!r}")
    m = BANNED_BPS_REGEX.search(cleaned)
    if m:
        raise ValueError(f"Banned BPS jargon '{m.group(0)}' in {ctx}: {cleaned!r}")


def shuffle_4_options(
    rng: random.Random, correct_text: str, distractors: list[str], ctx: str
) -> tuple[list[dict[str, str]], str]:
    all_texts = [clean_text(correct_text)] + [clean_text(d) for d in distractors]
    if len(all_texts) != 4:
        raise ValueError(f"Expected 4 options in {ctx}, got {len(all_texts)}")
    if len({t.lower() for t in all_texts}) != 4:
        raise ValueError(f"Duplicate option text in {ctx}: {all_texts}")
    tagged = [("CORRECT", all_texts[0])] + [(f"D{i}", all_texts[i]) for i in range(1, 4)]
    rng.shuffle(tagged)
    keys = ["A", "B", "C", "D"]
    opts = []
    ans_key = "A"
    for idx, (tag, txt) in enumerate(tagged):
        k = keys[idx]
        if tag == "CORRECT":
            ans_key = k
        opts.append({"key": k, "text": txt})
    return opts, ans_key
