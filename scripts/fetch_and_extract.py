"""
Extract and clean all real ProASN / Mansoskul / Literasi Digital / Potensi / RIASEC
questions from:
1. Local PDFs in PROASN_BANK_SOAL_DIR (default: ./bank-soal)
2. Kompas Skola ProASN articles (180, 200, 75)

Outputs: scripts/extracted_pool.json
"""

from __future__ import annotations

import hashlib
import html
import json
import os
import re
import urllib.request
from typing import Any

import fitz

BANK_DIR = os.environ.get("PROASN_BANK_SOAL_DIR", "./bank-soal")
OUT_PATH = os.path.join(os.path.dirname(__file__), "extracted_pool.json")


def clean_ascii(text: str) -> str:
    if not text:
        return ""
    text = html.unescape(text)
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2212": "-",
        "\u2192": "->",
        "\u2022": "-",
        "\u25aa": "-",
        "\u00b7": "-",
        "\u201c": '"',
        "\u201d": '"',
        "\u2018": "'",
        "\u2019": "'",
        "\u2026": "...",
        "\u00a0": " ",
        "\u00ad": "",
        "\uf0a8": "",
        "\uf0b7": "",
        "\t": " ",
    }
    for k, v in replacements.items():
        text = text.replace(k, v)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def norm_hash(stem: str) -> str:
    s = re.sub(r"[^a-z0-9]", "", stem.lower())
    return hashlib.sha1(s.encode("utf-8")).hexdigest()[:16]


def strip_pdf_chrome(text: str) -> str:
    lines = []
    for ln in text.splitlines():
        s = ln.strip()
        if not s:
            lines.append("")
            continue
        if re.match(r"^Bank Soal Latihan .+Halaman \d+", s, re.I):
            continue
        if re.match(r"^Bahan latihan, bukan soal resmi BKN", s, re.I):
            continue
        if re.match(r"^Statistisi Ahli (Muda|Pertama)$", s, re.I):
            continue
        if re.match(r"^Halaman \d+$", s, re.I):
            continue
        if re.match(r"^Soal Manajemen Talenta ASN\s*\|?\s*Halaman \d+", s, re.I):
            continue
        if re.match(r"^Sumber:\s*[A-Z0-9,\s]+$", s):
            continue
        lines.append(ln)
    return "\n".join(lines)


def parse_mansoskul_pdf() -> list[dict[str, Any]]:
    path = os.path.join(BANK_DIR, "Bank_Soal_Kompetensi_Manajerial_Sosial_Kultural.pdf")
    doc = fitz.open(path)
    items: list[dict[str, Any]] = []
    current_comp = "integritas"
    comp_map = {
        "bab 3": "integritas",
        "bab 4": "kerjasama",
        "bab 5": "komunikasi",
        "bab 6": "orientasi_hasil",
        "bab 7": "pelayanan_publik",
        "bab 8": "pengembangan_diri",
        "bab 9": "mengelola_perubahan",
        "bab 10": "pengambilan_keputusan",
        "bab 11": "perekat_bangsa",
    }

    full_text = ""
    for pno in range(len(doc)):
        txt = strip_pdf_chrome(clean_ascii(doc[pno].get_text("text")))
        full_text += "\n" + txt

    # Split by Bab sections
    chunks = re.split(r"(?m)^(Bab \d+\..+)$", full_text)
    for i in range(1, len(chunks), 2):
        hdr = chunks[i].lower()
        body = chunks[i + 1] if i + 1 < len(chunks) else ""
        for k, v in comp_map.items():
            if k in hdr:
                current_comp = v
                break
        # Find section A. Soal Situasional up to B. Kemungkinan
        m = re.search(r"A\.\s*Soal Situasional(.*?)(?:B\.\s*Kemungkinan|$)", body, re.S)
        sec = m.group(1) if m else body
        # Parse numbered items
        q_blocks = re.split(r"(?m)^(\d+)\.\s+", sec)
        for j in range(1, len(q_blocks), 2):
            block = q_blocks[j + 1]
            # Extract options A..E and Jawaban terbaik
            ans_m = re.search(
                r"Jawaban terbaik:\s*([A-E])\s*\|\s*Skor:\s*(A=\d\s+B=\d\s+C=\d\s+D=\d\s+E=\d)[^\n]*\n?(.*)",
                block,
                re.S,
            )
            if not ans_m:
                continue
            best_key = ans_m.group(1)
            scores_str = ans_m.group(2)
            expl = clean_ascii(ans_m.group(3)).split("\n")[0].strip()
            weights = {}
            for pair in scores_str.split():
                ok, ov = pair.split("=")
                weights[ok] = int(ov)
            pre = block[: ans_m.start()].strip()
            opt_parts = re.split(r"(?m)^([A-E])\.\s+", pre)
            if len(opt_parts) < 11:
                continue
            stem = clean_ascii(opt_parts[0]).replace("\n", " ")
            opts = []
            for k in range(1, len(opt_parts), 2):
                ok = opt_parts[k]
                ot = clean_ascii(opt_parts[k + 1]).replace("\n", " ")
                if ok in ("A", "B", "C", "D", "E") and ot:
                    opts.append({"key": ok, "text": ot})
            if len(opts) == 5 and len(stem) > 15:
                items.append(
                    {
                        "section_code": "mansoskul",
                        "sub_category": current_comp,
                        "competency_tag": current_comp,
                        "question_type": "sjt",
                        "stem": stem,
                        "options": opts,
                        "correct_option": best_key,
                        "option_weights": weights,
                        "explanation": expl or f"Opsi {best_key} menunjukkan indikator perilaku kompetensi {current_comp.replace('_', ' ')} paling optimal (skor 5).",
                        "source_ref": "Bank Soal Mansoskul ProASN",
                    }
                )
    return items


def parse_litdig_pdf() -> list[dict[str, Any]]:
    path = os.path.join(BANK_DIR, "Bank_Soal_Literasi_Digital_ProASN_2026.pdf")
    doc = fitz.open(path)
    full_text = "\n".join(strip_pdf_chrome(clean_ascii(pg.get_text("text"))) for pg in doc)
    pillar_map = {
        "bab 2": "digital_skills",
        "bab 3": "digital_ethics",
        "bab 4": "digital_safety",
        "bab 5": "digital_culture",
    }
    items: list[dict[str, Any]] = []
    chunks = re.split(r"(?m)^(Bab \d+\..+)$", full_text)
    for i in range(1, len(chunks), 2):
        hdr = chunks[i].lower()
        body = chunks[i + 1] if i + 1 < len(chunks) else ""
        pillar = None
        for k, v in pillar_map.items():
            if k in hdr:
                pillar = v
                break
        if not pillar:
            continue
        q_blocks = re.split(r"(?m)^(\d+)\.\s+", body)
        for j in range(1, len(q_blocks), 2):
            block = q_blocks[j + 1]
            ans_m = re.search(r"(?i)Jawaban:\s*([A-E])\b[^\n]*\n?(.*?)(?=\n\d+\.|\Z)", block, re.S)
            if not ans_m:
                continue
            key = ans_m.group(1).upper()
            expl = clean_ascii(ans_m.group(2)).replace("\n", " ")
            # Trim trailing non-explanation sections if last question in chapter
            expl = re.split(r"(?i)\b(Glosarium|Rekap Kunci|Yang Harus Dipelajari)\b", expl)[0].strip()
            pre = block[: ans_m.start()].strip()
            opt_parts = re.split(r"(?m)^([A-E])\.\s+", pre)
            if len(opt_parts) < 9:
                continue
            stem = clean_ascii(opt_parts[0]).replace("\n", " ")
            opts = []
            for k in range(1, len(opt_parts), 2):
                ok = opt_parts[k]
                ot = clean_ascii(opt_parts[k + 1]).replace("\n", " ")
                if ok in ("A", "B", "C", "D", "E") and ot:
                    opts.append({"key": ok, "text": ot})
            if len(opts) >= 4 and any(o["key"] == key for o in opts) and len(stem) > 15:
                items.append(
                    {
                        "section_code": "literasi_digital",
                        "sub_category": pillar,
                        "competency_tag": pillar,
                        "question_type": "mcq",
                        "stem": stem,
                        "options": opts,
                        "correct_option": key,
                        "option_weights": None,
                        "explanation": expl[:450] or f"Jawaban tepat adalah {key} sesuai prinsip {pillar.replace('_', ' ')}.",
                        "source_ref": "Bank Soal Literasi Digital ProASN 2026",
                    }
                )
    return items


def parse_manajemen_talenta_pdf() -> list[dict[str, Any]]:
    path = os.path.join(
        BANK_DIR, "Tidak Resmi, Contoh Soal Manajemen TalentaASN dan Kunci Jawaban + Pembahasan.pdf"
    )
    doc = fitz.open(path)
    full_text = "\n".join(strip_pdf_chrome(clean_ascii(pg.get_text("text"))) for pg in doc[2:])
    items: list[dict[str, Any]] = []
    q_blocks = re.split(r"(?m)^(\d+)\.\s+", full_text)
    for j in range(1, len(q_blocks), 2):
        block = q_blocks[j + 1]
        ans_m = re.search(r"Jawaban:\s*([A-E])\b[^\n]*\n?(.*?)$", block, re.S)
        if not ans_m:
            continue
        key = ans_m.group(1).upper()
        tail = clean_ascii(ans_m.group(2))
        pm = re.search(r"Pembahasan:\s*(.*)", tail, re.S)
        expl = clean_ascii(pm.group(1)).replace("\n", " ") if pm else tail.replace("\n", " ")
        expl = re.sub(r"\s*Bagian [IVX]+\..*$", "", expl).strip()
        pre = block[: ans_m.start()].strip()
        opt_parts = re.split(r"(?m)^([A-E])\.\s+", pre)
        if len(opt_parts) < 9:
            continue
        stem = clean_ascii(opt_parts[0]).replace("\n", " ")
        opts = []
        for k in range(1, len(opt_parts), 2):
            ok = opt_parts[k]
            ot = clean_ascii(opt_parts[k + 1]).replace("\n", " ")
            if ok in ("A", "B", "C", "D", "E") and ot:
                opts.append({"key": ok, "text": ot})
        if len(opts) >= 4 and any(o["key"] == key for o in opts) and len(stem) > 15:
            # Classify competency tag by keywords
            low = (stem + " " + expl).lower()
            if any(w in low for w in ["integritas", "suap", "gratifikasi", "jujur", "kode etik", "netralitas"]):
                comp = "integritas"
            elif any(w in low for w in ["tim", "kolaborasi", "kerja sama", "koordinasi", "lintas"]):
                comp = "kerjasama"
            elif any(w in low for w in ["komunikasi", "aspirasi", "rapat", "lisan", "tulisan"]):
                comp = "komunikasi"
            elif any(w in low for w in ["target", "kinerja", "skp", "kualitas", "efisiensi", "hasil"]):
                comp = "orientasi_hasil"
            elif any(w in low for w in ["pelayanan", "masyarakat", "publik", "pengguna layanan"]):
                comp = "pelayanan_publik"
            elif any(w in low for w in ["pengembangan", "kompetensi", "mentoring", "diklat", "talenta", "kotak"]):
                comp = "pengembangan_diri"
            elif any(w in low for w in ["perubahan", "inovasi", "transformasi", "adaptasi", "digital"]):
                comp = "mengelola_perubahan"
            elif any(w in low for w in ["keputusan", "risiko", "prioritas", "solusi"]):
                comp = "pengambilan_keputusan"
            else:
                comp = "perekat_bangsa"
            items.append(
                {
                    "section_code": "mansoskul",
                    "sub_category": comp,
                    "competency_tag": comp,
                    "question_type": "sjt",
                    "stem": stem,
                    "options": opts,
                    "correct_option": key,
                    "option_weights": None,
                    "explanation": expl[:450] or f"Jawaban tepat adalah {key}.",
                    "source_ref": "Bank Soal Manajemen Talenta ASN",
                }
            )
    return items


def parse_potensi_pdf() -> list[dict[str, Any]]:
    path = os.path.join(BANK_DIR, "Bank_Soal_Potensi_Psikologis_ProASN_2026.pdf")
    doc = fitz.open(path)
    full_text = "\n".join(strip_pdf_chrome(clean_ascii(pg.get_text("text"))) for pg in doc[5:])
    items: list[dict[str, Any]] = []
    # Track current sub_category from section headings
    lines = full_text.splitlines()
    subcat = "verbal"
    buf: list[str] = []
    sections: list[tuple[str, str]] = []
    for ln in lines:
        low = ln.strip().lower()
        if low.startswith("2.1 kemampuan verbal"):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "verbal"
        elif low.startswith("2.2 kemampuan numerik"):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "numerik"
        elif low.startswith("2.3 penalaran logis"):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "penalaran"
        elif low.startswith("2.4 kemampuan figural"):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "figural_text"
        elif low.startswith("bab 3."):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "penalaran"
        elif re.match(r"^bab [4-9]\.", low):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "potensi_sjt"
        elif low.startswith("bab 10."):
            sections.append((subcat, "\n".join(buf)))
            buf = []
            subcat = "skip"
        else:
            buf.append(ln)
    sections.append((subcat, "\n".join(buf)))

    for cat, txt in sections:
        if cat in ("skip", "figural_text"):
            continue
        q_blocks = re.split(r"(?m)^(\d+)\.\s+", txt)
        for j in range(1, len(q_blocks), 2):
            block = q_blocks[j + 1]
            # SJT or standard Jawaban
            sjt_m = re.search(
                r"Jawaban terbaik:\s*([A-E])\s*\|\s*Skor:\s*(A=\d\s+B=\d\s+C=\d\s+D=\d\s+E=\d)[^\n]*\n?(.*)",
                block,
                re.S,
            )
            std_m = re.search(r"(?i)Jawaban:\s*([A-E])\b[^\n]*\n?(.*)", block, re.S)
            if sjt_m:
                key = sjt_m.group(1)
                weights = {p.split("=")[0]: int(p.split("=")[1]) for p in sjt_m.group(2).split()}
                expl = clean_ascii(sjt_m.group(3)).split("\n")[0].strip()
                pre = block[: sjt_m.start()].strip()
                qtype = "sjt"
            elif std_m:
                key = std_m.group(1).upper()
                weights = None
                expl = clean_ascii(std_m.group(2)).split("\n")[0].strip()
                pre = block[: std_m.start()].strip()
                qtype = "mcq"
            else:
                continue
            opt_parts = re.split(r"(?m)^([A-E])\.\s+", pre)
            if len(opt_parts) < 9:
                continue
            stem = clean_ascii(opt_parts[0]).replace("\n", " ")
            opts = []
            for k in range(1, len(opt_parts), 2):
                ok = opt_parts[k]
                ot = clean_ascii(opt_parts[k + 1]).replace("\n", " ")
                if ok in ("A", "B", "C", "D", "E") and ot:
                    opts.append({"key": ok, "text": ot})
            if len(opts) >= 4 and any(o["key"] == key for o in opts) and len(stem) > 8:
                items.append(
                    {
                        "section_code": "potensi",
                        "sub_category": "penalaran" if cat == "potensi_sjt" else cat,
                        "competency_tag": cat,
                        "question_type": qtype,
                        "stem": stem,
                        "options": opts,
                        "correct_option": key,
                        "option_weights": weights,
                        "explanation": expl[:450] or f"Jawaban tepat adalah {key}.",
                        "source_ref": "Bank Soal Potensi Psikologis ProASN 2026",
                    }
                )
    return items


def parse_psikotes_pdf() -> list[dict[str, Any]]:
    path = os.path.join(BANK_DIR, "PSIKOTES_LENGKAP.pdf")
    if not os.path.exists(path):
        return []
    doc = fitz.open(path)
    items: list[dict[str, Any]] = []
    # Verbal / Analogi / Silogisme / Deret text lives mainly in pages 1..180
    full_text = "\n".join(clean_ascii(doc[i].get_text("text")) for i in range(min(190, len(doc))))
    q_blocks = re.split(r"(?m)^(\d+)\.\s+", full_text)
    for j in range(1, len(q_blocks), 2):
        block = q_blocks[j + 1]
        if len(block) > 2200:
            continue
        ans_m = re.search(r"Jawaban:\s*([A-E])\b", block)
        if not ans_m:
            continue
        key = ans_m.group(1).upper()
        pre = block[: ans_m.start()].strip()
        pm = re.search(r"Pembahasan:\s*(.*)", pre, re.S)
        expl = clean_ascii(pm.group(1)).replace("\n", " ") if pm else ""
        q_part = pre[: pm.start()].strip() if pm else pre
        opt_parts = re.split(r"(?m)^([A-E])\.\s+", q_part)
        if len(opt_parts) < 9:
            continue
        stem = clean_ascii(opt_parts[0]).replace("\n", " ")
        # Skip garbage OCR or image-dependent references
        if any(bad in stem.lower() for bad in ["gambar di bawah", "perhatikan gambar", "berikut ini merupakan gambar"]):
            continue
        opts = []
        for k in range(1, len(opt_parts), 2):
            ok = opt_parts[k]
            ot = clean_ascii(opt_parts[k + 1]).replace("\n", " ")
            if ok in ("A", "B", "C", "D", "E") and ot:
                opts.append({"key": ok, "text": ot})
        if len(opts) >= 4 and any(o["key"] == key for o in opts) and 3 <= len(stem) <= 450:
            # Classify verbal vs penalaran vs numerik
            if re.search(r"\d+\s*,\s*\d+", stem) or re.search(r"\d+\s*[\+\-\*x/=]\s*\d+", stem):
                subcat = "numerik"
            elif len(stem.split()) >= 8:
                subcat = "penalaran"
            else:
                subcat = "verbal"
            # Add clear prefix for single-word synonym/antonym items
            if len(stem.split()) <= 3 and ":" not in stem:
                stem_display = f"Pilih kata yang memiliki padanan atau hubungan makna paling tepat dengan: {stem}"
                if "lawan kata" in expl.lower() or "antonim" in expl.lower():
                    stem_display = f"Pilih antonim (lawan kata) yang paling tepat dari kata: {stem}"
                elif "sinonim" in expl.lower() or "persamaan" in expl.lower():
                    stem_display = f"Pilih sinonim (persamaan kata) yang paling tepat dari kata: {stem}"
            else:
                stem_display = stem
            items.append(
                {
                    "section_code": "potensi",
                    "sub_category": subcat,
                    "competency_tag": f"psikotes_{subcat}",
                    "question_type": "mcq",
                    "stem": stem_display,
                    "options": opts,
                    "correct_option": key,
                    "option_weights": None,
                    "explanation": expl[:450] or f"Jawaban tepat adalah {key}.",
                    "source_ref": "Bank Soal Psikotes Verbal & Penalaran",
                }
            )
    return items


def parse_kompas_articles() -> list[dict[str, Any]]:
    urls = [
        (
            "Kompas 180",
            "https://www.kompas.com/skola/read/2026/10/13/110000069/180-soal-profiling-asn-2026-dan-kunci-jawaban-untuk-latihan-kompetensi-dan?page=all",
        ),
        (
            "Kompas 200",
            "https://www.kompas.com/skola/read/2026/10/19/125331969/200-soal-profiling-asn-2026-dan-kunci-jawaban-dari-mansoskul-hingga-talent?page=all",
        ),
        (
            "Kompas 75",
            "https://www.kompas.com/skola/read/2025/12/18/113000069/75-contoh-soal-profiling-asn-bkn-yang-wajib-dicoba-agar-lebih-siap?page=all",
        ),
    ]
    items: list[dict[str, Any]] = []
    for label, u in urls:
        req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
        raw_html = urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "ignore")
        clean_html = re.sub(r"<(script|style)[^>]*>.*?</\1>", "", raw_html, flags=re.S | re.I)
        m = re.search(r'class="read__content"[^>]*>(.*?)<div class="tag', clean_html, re.S)
        body = m.group(1) if m else clean_html
        # Convert <p>, <br>, <h*> to newlines, keep text
        body = re.sub(r"<(/?p|/?div|/?li|br\s*/?|/?h[1-6])[^>]*>", "\n", body, flags=re.I)
        text = clean_ascii(re.sub(r"<[^>]+>", " ", body))
        # Walk lines tracking current section heading
        sec_tag = "mansoskul"
        sub_tag = "integritas"
        lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        # Remove "Baca juga:" lines
        lines = [ln for ln in lines if not ln.lower().startswith("baca juga:")]

        cur_lines: list[str] = []
        blocks: list[tuple[str, str, str]] = []
        for ln in lines:
            low = ln.lower()
            if low in ("integritas",):
                sec_tag, sub_tag = "mansoskul", "integritas"
                continue
            if low in ("kerja sama", "kerjasama"):
                sec_tag, sub_tag = "mansoskul", "kerjasama"
                continue
            if low in ("komunikasi",):
                sec_tag, sub_tag = "mansoskul", "komunikasi"
                continue
            if low.startswith("pelayanan"):
                sec_tag, sub_tag = "mansoskul", "pelayanan_publik"
                continue
            if low.startswith("perubahan") or "mengelola perubahan" in low:
                sec_tag, sub_tag = "mansoskul", "mengelola_perubahan"
                continue
            if "pengambilan keputusan" in low:
                sec_tag, sub_tag = "mansoskul", "pengambilan_keputusan"
                continue
            if "bagian 1: kompetensi manajerial" in low:
                sec_tag, sub_tag = "mansoskul", "integritas"
                continue
            if "numerik" in low and len(low) < 40:
                sec_tag, sub_tag = "potensi", "numerik"
                continue
            if "verbal" in low and len(low) < 40:
                sec_tag, sub_tag = "potensi", "verbal"
                continue
            if any(k in low for k in ["silogisme", "logika", "penalaran"]) and len(low) < 60:
                sec_tag, sub_tag = "potensi", "penalaran"
                continue
            if "kepribadian" in low and len(low) < 55:
                sec_tag, sub_tag = "mansoskul", "orientasi_hasil"
                continue
            if "etika digital" in low:
                sec_tag, sub_tag = "literasi_digital", "digital_ethics"
                continue
            if "keamanan data" in low:
                sec_tag, sub_tag = "literasi_digital", "digital_safety"
                continue
            if "penggunaan teknologi" in low or "definisi" == low:
                sec_tag, sub_tag = "literasi_digital", "digital_skills"
                continue
            if "ai dan cloud" in low:
                sec_tag, sub_tag = "literasi_digital", "digital_culture"
                continue
            if "minat kerja" in low or "preferensi karier" in low:
                sec_tag, sub_tag = "skip", "riasec"
                continue
            if re.match(r"^\d+\.\s+", ln):
                if cur_lines:
                    blocks.append((sec_tag, sub_tag, "\n".join(cur_lines)))
                cur_lines = [ln]
            else:
                if cur_lines:
                    cur_lines.append(ln)
        if cur_lines:
            blocks.append((sec_tag, sub_tag, "\n".join(cur_lines)))

        for sc, sub, blk in blocks:
            if sc == "skip":
                continue
            km = re.search(r"(?i)(?:Kunci\s+Jawaban|Jawaban|Kunci)\s*:\s*([A-E])\b", blk)
            if not km:
                continue
            key = km.group(1).upper()
            pre = blk[: km.start()].strip()
            pre = re.sub(r"^\d+\.\s+", "", pre)
            opt_parts = re.split(r"(?m)^([A-E])\.\s+", pre)
            if len(opt_parts) >= 9:
                stem = clean_ascii(opt_parts[0]).replace("\n", " ")
                opts = []
                for k in range(1, len(opt_parts), 2):
                    ok = opt_parts[k]
                    ot = clean_ascii(opt_parts[k + 1]).replace("\n", " ")
                    if ok in ("A", "B", "C", "D", "E") and ot:
                        opts.append({"key": ok, "text": ot})
            else:
                # Kompas 75 uses unlabeled option lines after stem
                raw_lines = [x.strip() for x in pre.splitlines() if x.strip()]
                if len(raw_lines) < 5:
                    continue
                stem = raw_lines[0]
                letters = ["A", "B", "C", "D", "E"]
                opts = [{"key": letters[idx], "text": raw_lines[1 + idx]} for idx in range(min(4, len(raw_lines) - 1))]
                # Re-classify Kompas 75 based on keywords
                low = stem.lower()
                if any(w in low for w in ["digital", "sandi", "phishing", "media sosial", "data pribadi", "hoaks", "cloud", "perangkat lunak"]):
                    sc, sub = "literasi_digital", "digital_safety"
                elif re.search(r"\d", stem) and ("=" in stem or "%" in stem or "rata" in low or "selisih" in low):
                    sc, sub = "potensi", "numerik"
                elif any(w in low for w in ["semua ", "sebagian ", "sinonim", "antonim"]):
                    sc, sub = "potensi", "verbal"
                else:
                    sc, sub = "mansoskul", "integritas"
            if len(opts) >= 4 and any(o["key"] == key for o in opts) and len(stem) > 10:
                items.append(
                    {
                        "section_code": sc,
                        "sub_category": sub,
                        "competency_tag": sub,
                        "question_type": "sjt" if sc == "mansoskul" else "mcq",
                        "stem": stem,
                        "options": opts,
                        "correct_option": key,
                        "option_weights": None,
                        "explanation": f"Jawaban tepat adalah {key} berdasarkan kisi-kisi {sub.replace('_', ' ')} ProASN.",
                        "source_ref": label,
                    }
                )
    return items


def main() -> None:
    raw_items: list[dict[str, Any]] = []
    raw_items.extend(parse_mansoskul_pdf())
    raw_items.extend(parse_litdig_pdf())
    raw_items.extend(parse_manajemen_talenta_pdf())
    raw_items.extend(parse_potensi_pdf())
    raw_items.extend(parse_psikotes_pdf())
    raw_items.extend(parse_kompas_articles())

    seen = set()
    deduped: list[dict[str, Any]] = []
    counts: dict[str, int] = {}
    for it in raw_items:
        h = norm_hash(it["stem"])
        if h in seen:
            continue
        seen.add(h)
        deduped.append(it)
        k = f"{it['section_code']}:{it['sub_category']}"
        counts[k] = counts.get(k, 0) + 1

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump({"total": len(deduped), "counts": counts, "items": deduped}, f, ensure_ascii=True, indent=2)

    print(f"Total unique extracted items: {len(deduped)}")
    for k, v in sorted(counts.items()):
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
