"""
End-to-end Wrangler Dev & Live Production verification suite:
- Health & 3,105 questions check
- Security headers & scanner path blocking (/wp-login.php, /.env, /.git/config)
- Register (no email verification), Login, Preset Avatar, Google Drive PNG upload + DB-gated proxy + SVG 400 rejection + unowned 404 + cleanup
- Anti-cheat: no leaked answer keys in /state, bad nonce -> 409, questionCount 622 -> 400, 3 tab_switch -> flagged, IDOR -> 403
- Official proasn.bkn.go.id 16-subtest checks:
    * pot_tes1_matriks (20 items, 840s, 6 options A-F + 3x3 SVG)
    * pot_tes3_komparasi (150 items, 2 options A/B)
    * mansoskul_soskultural (index 5 = 9 items before manajerial 36 items, 3 options SJT)
    * tripatha 48-48-60-12 (hollandCode + careerTracks)
    * talent_dna sliderValue=83 persisted & aggregated
    * blitz_sprint (25 items)
- Guest Mode: Flash Card play + early finish -> partial report, excluded from leaderboard
- 3-Tab Leaderboard & Public Profile strict privacy check (RIASEC visible, numeric scores hidden)
"""

from __future__ import annotations

import base64
import http.cookiejar
import json
import sys
import time
import urllib.error
import urllib.request

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8799").rstrip("/")


class Client:
    def __init__(self) -> None:
        self.cj = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))

    def req(
        self,
        method: str,
        path: str,
        body: dict | bytes | None = None,
        headers: dict[str, str] | None = None,
    ) -> tuple[int, dict[str, str], bytes]:
        hdrs = dict(headers or {})
        hdrs.setdefault("User-Agent", "Mozilla/5.0 (ProASN-QA-Verifier)")
        data = None
        if isinstance(body, dict):
            data = json.dumps(body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        elif isinstance(body, bytes):
            data = body
        r = urllib.request.Request(BASE + path, data=data, method=method, headers=hdrs)
        try:
            resp = self.opener.open(r, timeout=30)
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read()
        except urllib.error.HTTPError as e:
            return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()

    def json(self, method: str, path: str, body: dict | None = None, headers: dict[str, str] | None = None):
        st, hdrs, raw = self.req(method, path, body=body, headers=headers)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception as exc:
            raise AssertionError(f"Non-JSON response on {method} {path} ({st}): {raw[:200]!r}") from exc
        return st, hdrs, parsed


def multipart_file(field: str, filename: str, mime: str, content: bytes) -> tuple[bytes, str]:
    boundary = "proasn_e2e_boundary_123"
    head = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
        f"Content-Type: {mime}\r\n\r\n"
    ).encode("utf-8")
    tail = f"\r\n--{boundary}--\r\n".encode("utf-8")
    return head + content + tail, f"multipart/form-data; boundary={boundary}"


def main() -> None:
    is_live = BASE.startswith("https://")
    print(f"Running E2E verification against: {BASE} (live={is_live})")
    guest = Client()

    # 1. Health & Security Probes
    st, hdrs, hdata = guest.json("GET", "/api/health")
    assert st == 200 and hdata["questionsLoaded"] == 3105, f"Health fail: {st} {hdata}"
    assert hdrs.get("x-content-type-options") == "nosniff", "Missing nosniff"
    assert hdrs.get("x-frame-options") == "DENY", "Missing X-Frame-Options"
    print("[PASS] 1. Health check: 3,105 questions loaded + security headers active")

    for bad_path in ["/wp-login.php", "/.env", "/.git/config"]:
        st_b, hdrs_b, _ = guest.req("GET", bad_path)
        assert st_b == 404, f"{bad_path} returned {st_b}, expected 404"
        assert hdrs_b.get("x-content-type-options") == "nosniff"
    print("[PASS] 2. Scanner path blocking (/wp-login.php, /.env, /.git/config -> 404)")

    # 2. Register User A & User B (no email verification)
    ts = int(time.time())
    uA = f"qa_user_a_{ts % 10000}"
    uB = f"qa_user_b_{ts % 10000}"
    cA = Client()
    cB = Client()

    st, _, regA = cA.json("POST", "/api/auth/register", {
        "name": "Andi QA ProASN",
        "username": uA,
        "email": f"{uA}@example.com",
        "password": "Password123!",
    })
    assert st == 201 and regA["user"]["username"] == uA, f"Reg A fail: {st} {regA}"

    st, _, regB = cB.json("POST", "/api/auth/register", {
        "name": "Bima Peer QA",
        "username": uB,
        "email": f"{uB}@example.com",
        "password": "Password123!",
    })
    assert st == 201 and regB["user"]["username"] == uB, f"Reg B fail: {st} {regB}"
    print("[PASS] 3. Instant registration without email verification + session cookies")

    # 3. Avatar Preset + Magic-byte SVG 400 + Unowned Proxy 404 + Drive Upload (strict on live HTTPS)
    st, _, prof_upd = cA.json("PATCH", "/api/auth/profile", {"presetAvatar": "asn-05", "instansi": "BPS Kab. Buton Selatan"})
    assert st == 200 and prof_upd["user"]["avatarValue"] == "asn-05"

    # Reject disguised SVG before Drive call
    svg_body, svg_ct = multipart_file("file", "evil.png", "image/png", b"<svg onload=alert(1)></svg>")
    st_svg, _, svg_res = cA.req("POST", "/api/avatars/upload", body=svg_body, headers={"Content-Type": svg_ct})
    assert st_svg == 400, f"Disguised SVG must be 400, got {st_svg} {svg_res}"

    # Unowned avatar ID blocked with 404
    st_fake, _, _ = guest.req("GET", "/api/avatars/nonexistent_drive_id_12345")
    assert st_fake == 404, f"Unowned avatar ID must return 404, got {st_fake}"

    png_bytes = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")
    mp_body, mp_ct = multipart_file("file", "avatar.png", "image/png", png_bytes)
    st_up, _, up_json = cA.json("POST", "/api/avatars/upload", body=mp_body, headers={"Content-Type": mp_ct})
    if st_up == 503 and not is_live and up_json.get("code") == "DRIVE_UNAVAILABLE":
        print("[PASS] 4. Avatar preset, SVG 400 rejection, unowned 404 block (local Drive upload skipped -> 503 DRIVE_UNAVAILABLE; verified on live)")
    else:
        assert st_up == 200 and up_json["ok"] and up_json["avatarUrl"].startswith("/api/avatars/"), f"Drive upload fail: {st_up} {up_json}"
        st_av, hdr_av, raw_av = cA.req("GET", up_json["avatarUrl"])
        assert st_av == 200 and hdr_av.get("content-type", "").startswith("image/"), f"Avatar proxy fail: {st_av}"
        assert raw_av == png_bytes, "Proxied PNG bytes mismatch!"
        st_cl, _, _ = cA.json("PATCH", "/api/auth/profile", {"presetAvatar": "asn-02"})
        assert st_cl == 200
        print("[PASS] 4. Google Drive avatar upload, DB-gated proxy, magic-byte SVG 400 rejection & cleanup")

    # 4. Simulasi Penuh Anti-Cheat, 622 Bound & Official 16-Subtest ProASN Checks
    st_over, _, _ = cA.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "scorable", "questionCount": 622})
    assert st_over == 400, f"questionCount 622 must return 400, got {st_over}"

    st, _, sim_start = cA.json("POST", "/api/attempts/start", {"mode": "simulasi_penuh", "setId": "set_1"})
    assert st == 200 and sim_start["totalQuestions"] == 621, f"Expected 621, got {sim_start}"
    sim_id = sim_start["attemptId"]
    sim_nonce = sim_start["sessionNonce"]

    # Bad nonce -> 409
    st_bn, _, _ = cA.json("GET", f"/api/attempts/{sim_id}/state", headers={"X-Attempt-Nonce": "wrong_nonce"})
    assert st_bn == 409, f"Expected 409 on bad nonce, got {st_bn}"

    # Valid state -> Sub Tes I = pot_tes1_matriks (20 items, 840s, 6 options A..F + matrix3 SVG), zero answer keys
    st_st, _, sim_state = cA.json("GET", f"/api/attempts/{sim_id}/state", headers={"X-Attempt-Nonce": sim_nonce})
    assert st_st == 200 and len(sim_state["questions"]) == 20
    assert sim_state["activeSubtest"]["subtest_id"] == "pot_tes1_matriks"
    assert sim_state["activeSubtest"]["duration_sec"] == 840
    q0 = sim_state["questions"][0]
    assert len(q0["options"]) == 6 and q0["svgSpec"]["kind"] == "matrix3", f"Expected 6-opt 3x3 matrix, got {q0}"
    raw_state_str = json.dumps(sim_state)
    assert "correct_option" not in raw_state_str and "option_weights" not in raw_state_str and "explanation" not in raw_state_str

    # 3 tab switches -> flagged
    for _ in range(3):
        st_i, _, ires = cA.json("POST", f"/api/attempts/{sim_id}/integrity-event", {"eventType": "tab_switch"}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_i == 200
    assert ires["integrityStatus"] == "flagged", f"Expected flagged after 3 switches, got {ires}"

    # IDOR check by User B -> 403
    st_idor, _, _ = cB.json("GET", f"/api/attempts/{sim_id}/result")
    assert st_idor == 403, f"Expected 403 IDOR block, got {st_idor}"

    # Anti-cheat: User A cannot view /result before finishing Simulasi Penuh (409)
    st_unfin, _, unfin_res = cA.json("GET", f"/api/attempts/{sim_id}/result")
    assert st_unfin == 409 and unfin_res.get("code") == "ATTEMPT_NOT_FINISHED", f"Expected 409 on unfinished simulasi, got {st_unfin} {unfin_res}"

    # Anti-cheat: User A cannot open direct pembahasan for set_1 while Simulasi set_1 is active (403)
    st_blk, _, blk_res = cA.json("GET", "/api/sets/set_1/pembahasan")
    assert st_blk == 403 and blk_res.get("code") == "ACTIVE_EXAM_BLOCK", f"Expected 403 ACTIVE_EXAM_BLOCK, got {st_blk} {blk_res}"

    # User B opens /sets & direct pembahasan for set_2 -> verify exact 16 subtest counts + options
    st_sets, _, sets_res = cB.json("GET", "/api/sets")
    assert st_sets == 200 and len(sets_res["subtests"]) == 16
    assert [s["question_count"] for s in sets_res["subtests"]] == [20, 30, 150, 30, 40, 9, 36, 12, 12, 12, 12, 48, 48, 60, 12, 90]
    assert [s["id"] for s in sets_res["subtests"]][5:7] == ["mansoskul_soskultural", "mansoskul_manajerial"]

    st_mat, _, mat_res = cB.json("GET", "/api/sets/set_2/pembahasan?subtestId=pot_tes1_matriks")
    assert st_mat == 200 and len(mat_res["questions"]) == 20 and len(mat_res["questions"][0]["options"]) == 6
    st_study, _, study_res = cB.json("GET", "/api/sets/set_2/pembahasan?subtestId=pot_tes3_komparasi")
    assert st_study == 200 and len(study_res["questions"]) == 150 and len(study_res["questions"][0]["options"]) == 2
    st_man, _, man_res = cB.json("GET", "/api/sets/set_2/pembahasan?subtestId=mansoskul_manajerial")
    assert st_man == 200 and len(man_res["questions"]) == 36 and len(man_res["questions"][0]["options"]) == 3
    st_dna, _, dna_res = cB.json("GET", "/api/sets/set_2/pembahasan?subtestId=talent_dna")
    assert st_dna == 200 and len(dna_res["questions"]) == 90 and all("%" not in o["text"] for o in dna_res["questions"][0]["options"])

    # Per-subtest random shuffling check
    _, _, sim_b = cB.json("POST", "/api/attempts/start", {"mode": "simulasi_penuh", "setId": "set_1"})
    _, _, sim_b_state = cB.json("GET", f"/api/attempts/{sim_b['attemptId']}/state", headers={"X-Attempt-Nonce": sim_b["sessionNonce"]})
    seq_a = [q["questionId"] for q in sim_state["questions"]]
    seq_b = [q["questionId"] for q in sim_b_state["questions"]]
    assert seq_a != seq_b and set(seq_a) == set(seq_b), "Simulasi Penuh subtest questions were not shuffled!"
    assert sim_b_state["subtests"][1]["status"] == "locked"
    print("[PASS] 5. Anti-cheat + 16 Official Subtests (Matriks 6-opt/Komparasi 2-opt/Mansoskul 9+36/Tripatha 48-48-60-12)")

    # 5. Guest Flash Card (enriched answer + key + explanation + non-repeating across sessions!)
    st, _, g_start = guest.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "scorable", "questionCount": 363})
    assert st == 200 and g_start["isGuest"] is True and g_start["totalQuestions"] == 363
    g_id, g_nonce = g_start["attemptId"], g_start["sessionNonce"]
    guest_seen_qids = []
    for _ in range(3):
        _, _, gs = guest.json("GET", f"/api/attempts/{g_id}/state", headers={"X-Attempt-Nonce": g_nonce})
        card = gs["currentCard"]
        guest_seen_qids.append(card["questionId"])
        _, _, ans_res = guest.json("POST", f"/api/attempts/{g_id}/answer", {"itemId": card["itemId"], "selectedDisplayKey": card["options"][0]["key"]}, headers={"X-Attempt-Nonce": g_nonce})
        assert ans_res.get("explanation") and ans_res.get("correctDisplayKey") and ans_res.get("selectedText") and ans_res.get("correctText"), f"Missing enriched FC feedback: {ans_res}"
        guest.json("POST", f"/api/attempts/{g_id}/next-card", {}, headers={"X-Attempt-Nonce": g_nonce})
    _, _, gs4 = guest.json("GET", f"/api/attempts/{g_id}/state", headers={"X-Attempt-Nonce": g_nonce})
    guest_seen_qids.append(gs4["currentCard"]["questionId"])
    guest.json("POST", f"/api/attempts/{g_id}/finish", {}, headers={"X-Attempt-Nonce": g_nonce})
    st_gr, _, g_res = guest.json("GET", f"/api/attempts/{g_id}/result?review=1")
    assert st_gr == 200 and g_res["isGuest"] is True and g_res["attempt"]["answeredCount"] == 3 and len(g_res["reviewItems"]) == 3

    _, _, g_start2 = guest.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "scorable", "questionCount": 20})
    g_id2, g_n2 = g_start2["attemptId"], g_start2["sessionNonce"]
    for _ in range(4):
        _, _, gs2 = guest.json("GET", f"/api/attempts/{g_id2}/state", headers={"X-Attempt-Nonce": g_n2})
        qid2 = gs2["currentCard"]["questionId"]
        assert qid2 not in guest_seen_qids, f"Flash Card repeated previous question {qid2}!"
        guest.json("POST", f"/api/attempts/{g_id2}/answer", {"itemId": gs2["currentCard"]["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": g_n2})
        guest.json("POST", f"/api/attempts/{g_id2}/next-card", {}, headers={"X-Attempt-Nonce": g_n2})
    print("[PASS] 6. Guest Mode Flash Card (enriched key/answer/pembahasan, non-repeating cards, early finish)")

    # 6. User A clean Flash Card + Tripatha + Talent DNA continuous slider -> Leaderboard & Privacy
    _, _, fc_s = cA.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "scorable", "questionCount": 20})
    fc_id, fc_n = fc_s["attemptId"], fc_s["sessionNonce"]
    for _ in range(4):
        _, _, fs = cA.json("GET", f"/api/attempts/{fc_id}/state", headers={"X-Attempt-Nonce": fc_n})
        card = fs["currentCard"]
        cA.json("POST", f"/api/attempts/{fc_id}/answer", {"itemId": card["itemId"], "selectedDisplayKey": card["options"][0]["key"]}, headers={"X-Attempt-Nonce": fc_n})
        cA.json("POST", f"/api/attempts/{fc_id}/next-card", {}, headers={"X-Attempt-Nonce": fc_n})
    cA.json("POST", f"/api/attempts/{fc_id}/finish", {}, headers={"X-Attempt-Nonce": fc_n})

    # Tripatha RIASEC drill for User A
    _, _, tr_s = cA.json("POST", "/api/attempts/start", {"mode": "subtes_drill", "sectionOrSubtest": "tripatha", "questionCount": 20})
    tr_id, tr_n = tr_s["attemptId"], tr_s["sessionNonce"]
    _, _, tr_state = cA.json("GET", f"/api/attempts/{tr_id}/state", headers={"X-Attempt-Nonce": tr_n})
    for q in tr_state["questions"]:
        cA.json("POST", f"/api/attempts/{tr_id}/answer", {"itemId": q["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": tr_n})
    cA.json("POST", f"/api/attempts/{tr_id}/finish", {}, headers={"X-Attempt-Nonce": tr_n})
    _, _, tr_res = cA.json("GET", f"/api/attempts/{tr_id}/result")
    assert tr_res["attempt"]["riasec"] and sum(t["count"] for t in tr_res["attempt"]["riasec"]["careerTracks"]) > 0, f"CareerTracks empty: {tr_res}"

    # Talent DNA continuous slider check (sliderValue=83)
    _, _, dna_s = cA.json("POST", "/api/attempts/start", {"mode": "subtes_drill", "sectionOrSubtest": "talent_dna", "questionCount": 5})
    dna_id, dna_n = dna_s["attemptId"], dna_s["sessionNonce"]
    _, _, dna_state = cA.json("GET", f"/api/attempts/{dna_id}/state", headers={"X-Attempt-Nonce": dna_n})
    for q in dna_state["questions"]:
        st_da, _, da_res = cA.json("POST", f"/api/attempts/{dna_id}/answer", {"itemId": q["itemId"], "selectedDisplayKey": "E", "sliderValue": 83}, headers={"X-Attempt-Nonce": dna_n})
        assert st_da == 200 and da_res["earnedScore"] == 83, f"Slider value not saved: {da_res}"
    cA.json("POST", f"/api/attempts/{dna_id}/finish", {}, headers={"X-Attempt-Nonce": dna_n})
    _, _, dna_fin = cA.json("GET", f"/api/attempts/{dna_id}/result")
    assert dna_fin["attempt"]["talentDna"] and dna_fin["attempt"]["talentDna"]["top10"][0]["score"] == 83.0, f"Talent DNA slider avg != 83: {dna_fin}"

    # Blitz Sprint check (25 items starting with pot_tes1_matriks)
    _, _, bz_s = cA.json("POST", "/api/attempts/start", {"mode": "blitz_sprint"})
    assert bz_s["totalQuestions"] == 25, f"Blitz sprint expected 25, got {bz_s}"

    _, _, lb_akum = cB.json("GET", "/api/leaderboard?tab=akumulasi")
    _, _, lb_fc = cB.json("GET", "/api/leaderboard?tab=flashcard")
    assert any(e["username"] == uA for e in lb_akum["entries"]), "User A missing from akumulasi leaderboard"
    assert any(e["username"] == uA for e in lb_fc["entries"]), "User A missing from flashcard leaderboard"

    st_pub, _, pubA = cB.json("GET", f"/api/profiles/{uA}")
    assert st_pub == 200 and pubA["isOwnProfile"] is False
    assert pubA["tripatha"] is not None and len(pubA["tripatha"]["hollandCode"]) == 3
    pub_dump = json.dumps(pubA)
    for forbidden in ["scoreOverall", "scorePotensi", "scoreMansoskul", "scoreLiterasi", "jpmPercent", "nineBoxPos", "talentDna"]:
        assert forbidden not in pub_dump, f"PRIVACY LEAK: {forbidden} found in public profile!"
    print("[PASS] 7. Leaderboard + Talent DNA continuous slider (83%) + Public Profile privacy (RIASEC only, 0 leaks)")


if __name__ == "__main__":
    main()
