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
from uuid import uuid4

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
    for pwa_path in [
        "/site.webmanifest",
        "/sw.js",
        "/icons/icon-192.png",
        "/icons/icon-512.png",
        "/icons/icon-maskable-512.png",
        "/fonts/plus-jakarta-sans-latin.woff2",
        "/fonts/bricolage-grotesque-latin.woff2",
        "/fonts/jetbrains-mono-latin.woff2",
    ]:
        st_pw, hdr_pw, body_pw = guest.req("GET", pwa_path)
        assert st_pw == 200, f"PWA asset {pwa_path} returned {st_pw}"
        if pwa_path == "/sw.js":
            assert hdr_pw.get("service-worker-allowed") == "/", f"Missing Service-Worker-Allowed on /sw.js: {hdr_pw}"
            assert b"/fonts/plus-jakarta-sans-latin.woff2" in body_pw, "SW missing precached self-hosted fonts"
        if pwa_path.endswith(".woff2"):
            assert body_pw[:4] == b"wOF2", f"Invalid WOFF2 bytes for {pwa_path}"
    st_ob, _, ob_res = guest.json("GET", "/api/offline-bank")
    assert st_ob == 200 and ob_res["totalQuestions"] == 3105 and len(ob_res["sets"]) == 5 and len(ob_res["subtests"]) == 16, (
        f"Offline bank fail: {st_ob}"
    )
    print("[PASS] 1. Health + PWA manifest/sw/icons + offline-bank (3,105 questions) + security headers active")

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
    guest2 = Client()
    guest_off: Client | None = None
    g2_tok: str | None = None
    g_tok: str | None = None
    g_off_tok: str | None = None

    st, hdr_reg, regA = cA.json("POST", "/api/auth/register", {
        "name": "Andi QA ProASN",
        "username": uA,
        "email": f"{uA}@example.com",
        "password": "Password123!",
    })
    assert st == 201 and regA["user"]["username"] == uA and regA.get("sessionToken"), f"Reg A fail: {st} {regA}"
    assert "Max-Age=34560000" in hdr_reg.get("set-cookie", "") and "Expires=" in hdr_reg.get("set-cookie", ""), (
        f"Expected 400-day persistent session cookie, got {hdr_reg.get('set-cookie')}"
    )

    # Permanent session restore + explicit logout revocation test via dedicated throwaway account
    uPerm = f"qa_perm_{ts % 10000}"
    cPerm = Client()
    st_pr, _, regP = cPerm.json("POST", "/api/auth/register", {
        "name": "Perm Session QA",
        "username": uPerm,
        "email": f"{uPerm}@example.com",
        "password": "Password123!",
    })
    assert st_pr == 201 and regP.get("sessionToken"), f"Reg Perm fail: {st_pr}"
    perm_tok = regP["sessionToken"]
    cRestored = Client()
    st_me_none, _, me_none = cRestored.json("GET", "/api/auth/me")
    assert st_me_none == 200 and me_none["user"] is None
    st_rs, hdr_rs, rs_res = cRestored.json("POST", "/api/auth/restore-session", {"sessionToken": perm_tok})
    assert st_rs == 200 and rs_res["user"]["username"] == uPerm and "Max-Age=34560000" in hdr_rs.get("set-cookie", ""), (
        f"Restore session fail: {st_rs} {rs_res}"
    )
    st_me_ok, _, me_ok = cRestored.json("GET", "/api/auth/me")
    assert st_me_ok == 200 and me_ok["user"]["username"] == uPerm
    st_lo, _, _ = cRestored.json("POST", "/api/auth/logout", {"sessionToken": perm_tok})
    assert st_lo == 200
    st_rs_dead, _, _ = Client().json("POST", "/api/auth/restore-session", {"sessionToken": perm_tok})
    assert st_rs_dead == 401, f"Revoked session token must fail 401 after logout, got {st_rs_dead}"
    cPermRe = Client()
    st_pl, _, _ = cPermRe.json("POST", "/api/auth/login", {"identifier": uPerm, "password": "Password123!"})
    assert st_pl == 200
    st_pdel, _, _ = cPermRe.json("DELETE", "/api/auth/me")
    assert st_pdel == 200

    st, _, regB = cB.json("POST", "/api/auth/register", {
        "name": "Bima Peer QA",
        "username": uB,
        "email": f"{uB}@example.com",
        "password": "Password123!",
    })
    assert st == 201 and regB["user"]["username"] == uB, f"Reg B fail: {st} {regB}"
    print("[PASS] 3. Instant registration without email verification + session cookies")
    all_passed = False
    try:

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

        # Initial authentic BKN Daftar Tes state (cannot jump to subtest 2!)
        st_dt, _, dt_state = cA.json("GET", f"/api/attempts/{sim_id}/state", headers={"X-Attempt-Nonce": sim_nonce})
        assert st_dt == 200 and dt_state["viewPhase"] == "daftar_tes", f"Expected daftar_tes, got {dt_state}"
        assert dt_state["subtests"][0]["status"] == "pending_intro" and dt_state["subtests"][1]["status"] == "locked"

        # Tab/app switches during Daftar Tes / Instruksi break must be safely ignored
        st_brk, _, brk_res = cA.json("POST", f"/api/attempts/{sim_id}/integrity-event", {"eventType": "tab_switch"}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_brk == 200 and brk_res.get("ignored") is True and brk_res["violationCount"] == 0, (
            f"Simulasi break tab_switch must be ignored, got {brk_res}"
        )

        st_jump, _, _ = cA.json("POST", f"/api/attempts/{sim_id}/open-instruksi", {"subtestIdx": 2}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_jump == 403, f"Expected 403 SUBTEST_LOCKED on subtest jump, got {st_jump}"

        # Open Instruksi -> Start Subtest 0
        st_oi, _, oi_res = cA.json("POST", f"/api/attempts/{sim_id}/open-instruksi", {"subtestIdx": 0}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_oi == 200 and oi_res["viewPhase"] == "instruksi"
        st_ss, _, ss_res = cA.json("POST", f"/api/attempts/{sim_id}/start-subtest", {}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_ss == 200 and ss_res["viewPhase"] == "ujian" and ss_res["deadlineAt"]

        # Valid state -> Sub Tes I = pot_tes1_matriks (20 items, 840s, 6 options A..F + matrix3 SVG), zero answer keys
        st_st, _, sim_state = cA.json("GET", f"/api/attempts/{sim_id}/state", headers={"X-Attempt-Nonce": sim_nonce})
        assert st_st == 200 and len(sim_state["questions"]) == 20
        assert sim_state["activeSubtest"]["subtest_id"] == "pot_tes1_matriks"
        assert sim_state["activeSubtest"]["duration_sec"] == 840
        q0 = sim_state["questions"][0]
        assert len(q0["options"]) == 6 and q0["svgSpec"]["kind"] == "matrix3", f"Expected 6-opt 3x3 matrix, got {q0}"
        raw_state_str = json.dumps(sim_state)
        assert "correct_option" not in raw_state_str and "option_weights" not in raw_state_str and "explanation" not in raw_state_str

        # Cannot skip subtest before answering all 20 questions!
        st_inc, _, inc_res = cA.json("POST", f"/api/attempts/{sim_id}/next-subtest", {}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_inc == 400 and inc_res.get("code") == "SUBTEST_INCOMPLETE", f"Expected 400 SUBTEST_INCOMPLETE, got {st_inc} {inc_res}"

        # Answer all 20 items in Subtest 0, including responseMs > 1h (7_200_000ms) & lowercase key resilience check, then advance sequentially -> returns to daftar_tes at Subtest 1!
        for idx_q, q in enumerate(sim_state["questions"]):
            payload_ans = {
                "itemId": q["itemId"],
                "selectedDisplayKey": "a" if idx_q == 0 else "A",
                "responseMs": 7_200_000 if idx_q == 0 else 450,
            }
            st_sa, _, ans_sim = cA.json("POST", f"/api/attempts/{sim_id}/answer", payload_ans, headers={"X-Attempt-Nonce": sim_nonce})
            assert st_sa == 200, f"Simulasi answer fail on idx {idx_q}: {st_sa} {ans_sim}"

        # 3 tab switches during ACTIVE subtest (ujian) -> flagged + full integrityEvents list
        for _ in range(3):
            st_i, _, ires = cA.json("POST", f"/api/attempts/{sim_id}/integrity-event", {"eventType": "tab_switch", "detail": "Subtes aktif: Tes I"}, headers={"X-Attempt-Nonce": sim_nonce})
            assert st_i == 200 and not ires.get("ignored")
        assert ires["integrityStatus"] == "flagged", f"Expected flagged after 3 switches, got {ires}"
        assert isinstance(ires.get("integrityEvents"), list) and len(ires["integrityEvents"]) == 3, (
            f"Expected 3 integrityEvents on flagged response, got {ires}"
        )
        assert all(ev.get("eventType") == "tab_switch" and ev.get("createdAt") for ev in ires["integrityEvents"])

        _, _, sim_after_flag = cA.json("GET", f"/api/attempts/{sim_id}/state", headers={"X-Attempt-Nonce": sim_nonce})
        assert len(sim_after_flag.get("integrityEvents", [])) == 3, f"State missing integrityEvents: {sim_after_flag}"

        st_ns, _, ns_res = cA.json("POST", f"/api/attempts/{sim_id}/next-subtest", {}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_ns == 200 and ns_res["viewPhase"] == "daftar_tes" and ns_res["currentSubtestIdx"] == 1

        # Tab switch while back on Daftar Tes break after completing Subtest 0 -> safely ignored
        st_brk2, _, brk2_res = cA.json("POST", f"/api/attempts/{sim_id}/integrity-event", {"eventType": "window_blur"}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_brk2 == 200 and brk2_res.get("ignored") is True and brk2_res["violationCount"] == 3, (
            f"Daftar Tes window_blur break must be ignored, got {brk2_res}"
        )

        # IDOR check by User B -> 403
        st_idor, _, _ = cB.json("GET", f"/api/attempts/{sim_id}/result")
        assert st_idor == 403, f"Expected 403 IDOR block, got {st_idor}"

        # Anti-cheat: User A cannot view /result before finishing Simulasi Penuh (409)
        st_unfin, _, unfin_res = cA.json("GET", f"/api/attempts/{sim_id}/result")
        assert st_unfin == 409 and unfin_res.get("code") == "ATTEMPT_NOT_FINISHED", f"Expected 409 on unfinished simulasi, got {st_unfin} {unfin_res}"

        # Anti-cheat: User A cannot open direct pembahasan for set_1 or offline-bank while Simulasi set_1 is active (403)
        st_blk, _, blk_res = cA.json("GET", "/api/sets/set_1/pembahasan")
        assert st_blk == 403 and blk_res.get("code") == "ACTIVE_EXAM_BLOCK", f"Expected 403 ACTIVE_EXAM_BLOCK, got {st_blk} {blk_res}"
        st_ob_blk, _, ob_blk_res = cA.json("GET", "/api/offline-bank")
        assert st_ob_blk == 403 and ob_blk_res.get("code") == "ACTIVE_EXAM_BLOCK", (
            f"Expected 403 ACTIVE_EXAM_BLOCK on /api/offline-bank, got {st_ob_blk} {ob_blk_res}"
        )

        # Finish flagged Simulasi Penuh -> verify integrityEvents on result & private Profile, but EXCLUDED from Leaderboard
        st_sim_fin, _, _ = cA.json("POST", f"/api/attempts/{sim_id}/finish", {}, headers={"X-Attempt-Nonce": sim_nonce})
        assert st_sim_fin == 200
        st_sim_res, _, sim_res = cA.json("GET", f"/api/attempts/{sim_id}/result")
        assert st_sim_res == 200 and sim_res["attempt"]["integrityStatus"] == "flagged"
        assert len(sim_res["attempt"].get("integrityEvents", [])) == 3
        st_prof_sim, _, prof_sim = cA.json("GET", "/api/profile/me?tab=simulasi")
        assert st_prof_sim == 200 and prof_sim["simulasiAttempts"][0]["integrity_status"] == "flagged"
        assert len(prof_sim["simulasiAttempts"][0].get("integrity_events", [])) == 3
        _, _, lb_sim_chk = cB.json("GET", "/api/leaderboard?tab=simulasi")
        assert not any(e["username"] == uA for e in lb_sim_chk.get("entries", [])), "Flagged simulasi must NOT appear on leaderboard!"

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
        cB.json("POST", f"/api/attempts/{sim_b['attemptId']}/open-instruksi", {"subtestIdx": 0}, headers={"X-Attempt-Nonce": sim_b["sessionNonce"]})
        cB.json("POST", f"/api/attempts/{sim_b['attemptId']}/start-subtest", {}, headers={"X-Attempt-Nonce": sim_b["sessionNonce"]})
        _, _, sim_b_state = cB.json("GET", f"/api/attempts/{sim_b['attemptId']}/state", headers={"X-Attempt-Nonce": sim_b["sessionNonce"]})
        seq_a = [q["questionId"] for q in sim_state["questions"]]
        seq_b = [q["questionId"] for q in sim_b_state["questions"]]
        assert seq_a != seq_b and set(seq_a) == set(seq_b), "Simulasi Penuh subtest questions were not shuffled!"
        assert sim_b_state["subtests"][1]["status"] == "locked"
        print("[PASS] 5. Anti-cheat + Official BKN Sequential Flow (no subtest skip, 20/20 lock, Matriks 6-opt, 16 subtests)")

        # 5. Guest Flash Card (16 sequential subtests across all 5 sets, zero dupes in session, smart post-answer switch pause, Tripatha & non-repeat)
        st, _, g_start = guest.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "all", "questionCount": 621})
        assert st == 200 and g_start["isGuest"] is True and g_start["totalQuestions"] == 621, f"Expected 621 Flash Cards, got {g_start}"
        assert g_start.get("guestToken", "").startswith("gst_") and g_start.get("guestName", "").startswith("Guest "), (
            f"Expected auto guestToken + random Guest name, got {g_start}"
        )
        g_tok = g_start["guestToken"]
        g_id, g_nonce = g_start["attemptId"], g_start["sessionNonce"]
        guest_seen_qids = []
        sub_ids_seen = []

        for idx_fc in range(21):
            _, _, gs = guest.json("GET", f"/api/attempts/{g_id}/state", headers={"X-Attempt-Nonce": g_nonce})
            if idx_fc == 0:
                assert len(gs["subtests"]) == 16, f"Expected 16 sequential subtests, got {len(gs['subtests'])}"
                assert gs["subtests"][0]["subtest_id"] == "pot_tes1_matriks"
                assert gs["subtests"][11]["subtest_id"] == "tripatha_aktivitas"
                assert gs["subtests"][15]["subtest_id"] == "talent_dna"
            card = gs["currentCard"]
            guest_seen_qids.append(card["questionId"])
            sub_ids_seen.append(gs["activeSubtest"]["subtest_id"])
            if idx_fc == 0:
                assert card.get("cardDurationSec") == 42, f"Expected pot_tes1_matriks cardDurationSec=42, got {card.get('cardDurationSec')}"
            elif idx_fc == 20:
                assert card.get("cardDurationSec") == 24, f"Expected pot_tes2_numerik cardDurationSec=24, got {card.get('cardDurationSec')}"

            if idx_fc == 0:
                st_vi, _, vi_res = guest.json("POST", f"/api/attempts/{g_id}/integrity-event", {"eventType": "tab_switch"}, headers={"X-Attempt-Nonce": g_nonce})
                assert st_vi == 200 and not vi_res.get("ignored") and vi_res["violationCount"] == 1, f"Expected pre-answer violation #1, got {vi_res}"
                _, _, ans_res = guest.json("POST", f"/api/attempts/{g_id}/answer", {"itemId": card["itemId"], "selectedDisplayKey": card["options"][0]["key"]}, headers={"X-Attempt-Nonce": g_nonce})
                assert ans_res.get("explanation") and ans_res.get("selectedText"), f"Missing enriched FC feedback: {ans_res}"
                for ev in ("tab_switch", "window_blur"):
                    st_ig, _, ig_res = guest.json("POST", f"/api/attempts/{g_id}/integrity-event", {"eventType": ev}, headers={"X-Attempt-Nonce": g_nonce})
                    assert st_ig == 200 and ig_res.get("ignored") is True and ig_res["violationCount"] == 1, f"Post-answer {ev} was not ignored: {ig_res}"
            elif idx_fc == 1:
                st_vi2, _, vi_res2 = guest.json("POST", f"/api/attempts/{g_id}/integrity-event", {"eventType": "tab_switch"}, headers={"X-Attempt-Nonce": g_nonce})
                assert st_vi2 == 200 and not vi_res2.get("ignored") and vi_res2["violationCount"] == 2, f"Expected pre-answer violation #2, got {vi_res2}"
                guest.json("POST", f"/api/attempts/{g_id}/answer", {"itemId": card["itemId"], "selectedDisplayKey": card["options"][0]["key"]}, headers={"X-Attempt-Nonce": g_nonce})

            if idx_fc < 20:
                guest.json("POST", f"/api/attempts/{g_id}/next-card", {}, headers={"X-Attempt-Nonce": g_nonce})

        assert len(set(guest_seen_qids)) == 21, f"Duplicate questions in same Flash Card session: {len(set(guest_seen_qids))}/21"
        assert all(s == "pot_tes1_matriks" for s in sub_ids_seen[:20]), f"Expected first 20 cards in pot_tes1_matriks: {sub_ids_seen[:20]}"
        assert sub_ids_seen[20] == "pot_tes2_numerik", f"Expected card 21 to transition to pot_tes2_numerik, got {sub_ids_seen[20]}"

        guest.json("POST", f"/api/attempts/{g_id}/finish", {}, headers={"X-Attempt-Nonce": g_nonce})
        st_gr, _, g_res = guest.json("GET", f"/api/attempts/{g_id}/result?review=1")
        assert st_gr == 200 and g_res["isGuest"] is True and g_res["attempt"]["answeredCount"] == 2 and len(g_res["reviewItems"]) == 21
        assert all("subtestId" in r and "subtestTitle" in r and "competencyTag" in r and "answered" in r for r in g_res["reviewItems"])
        assert sum(1 for r in g_res["reviewItems"] if r["answered"]) == 2
        assert sum(1 for r in g_res["reviewItems"] if not r["answered"]) == 19

        # Tripatha Flash Card check (4 sequential subtests = 168 items, populates RIASEC!)
        st_tf, _, tf_start = guest.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "tripatha", "questionCount": 168})
        assert st_tf == 200 and tf_start["totalQuestions"] == 168, f"Expected 168 Tripatha Flash Cards, got {tf_start}"
        tf_id, tf_n = tf_start["attemptId"], tf_start["sessionNonce"]
        for t_idx in range(3):
            _, _, tfs = guest.json("GET", f"/api/attempts/{tf_id}/state", headers={"X-Attempt-Nonce": tf_n})
            if t_idx == 0:
                assert [s["subtest_id"] for s in tfs["subtests"]] == [
                    "tripatha_aktivitas",
                    "tripatha_keterampilan",
                    "tripatha_pekerjaan",
                    "tripatha_karakter",
                ]
            tc = tfs["currentCard"]
            if t_idx == 0:
                assert tc.get("cardDurationSec") == 6, f"Expected tripatha_aktivitas cardDurationSec=6, got {tc.get('cardDurationSec')}"
            guest_seen_qids.append(tc["questionId"])
            guest.json("POST", f"/api/attempts/{tf_id}/answer", {"itemId": tc["itemId"], "selectedDisplayKey": tc["options"][0]["key"]}, headers={"X-Attempt-Nonce": tf_n})
            guest.json("POST", f"/api/attempts/{tf_id}/next-card", {}, headers={"X-Attempt-Nonce": tf_n})
        guest.json("POST", f"/api/attempts/{tf_id}/finish", {}, headers={"X-Attempt-Nonce": tf_n})
        _, _, tf_res = guest.json("GET", f"/api/attempts/{tf_id}/result")
        assert tf_res["attempt"].get("riasec") and tf_res["attempt"]["riasec"]["hollandCode"], f"Tripatha Flash Card missing RIASEC: {tf_res}"

        _, _, g_start2 = guest.json("POST", "/api/attempts/start", {"mode": "flashcard", "sectionOrSubtest": "all", "questionCount": 20})
        g_id2, g_n2 = g_start2["attemptId"], g_start2["sessionNonce"]
        for _ in range(5):
            _, _, gs2 = guest.json("GET", f"/api/attempts/{g_id2}/state", headers={"X-Attempt-Nonce": g_n2})
            qid2 = gs2["currentCard"]["questionId"]
            assert qid2 not in guest_seen_qids, f"Flash Card repeated previous question {qid2}!"
            c2 = gs2["currentCard"]
            guest.json("POST", f"/api/attempts/{g_id2}/answer", {"itemId": c2["itemId"], "selectedDisplayKey": c2["options"][0]["key"]}, headers={"X-Attempt-Nonce": g_n2})
            guest.json("POST", f"/api/attempts/{g_id2}/next-card", {}, headers={"X-Attempt-Nonce": g_n2})
        print("[PASS] 6. Guest Mode Flash Card (16 sequential subtests, 621 cards / 5 sets, zero dupes, Tripatha, smart post-answer switch pause)")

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
        for idx_q, q in enumerate(dna_state["questions"]):
            payload_dna = {"itemId": q["itemId"], "selectedDisplayKey": "E"}
            if idx_q == 0:
                payload_dna["sliderValue"] = None
            else:
                payload_dna["sliderValue"] = 83
            st_da, _, da_res = cA.json("POST", f"/api/attempts/{dna_id}/answer", payload_dna, headers={"X-Attempt-Nonce": dna_n})
            assert st_da == 200, f"Talent DNA answer failed (inc. null sliderValue): {st_da} {da_res}"
            if idx_q > 0:
                assert da_res["earnedScore"] == 83, f"Slider value not saved: {da_res}"
        cA.json("POST", f"/api/attempts/{dna_id}/finish", {}, headers={"X-Attempt-Nonce": dna_n})
        _, _, dna_fin = cA.json("GET", f"/api/attempts/{dna_id}/result")
        assert dna_fin["attempt"]["talentDna"] and any(
            t["score"] == 83.0 for t in dna_fin["attempt"]["talentDna"]["top10"]
        ), f"Talent DNA slider 83 missing: {dna_fin}"

        # Blitz Sprint check (25 items, proportional subtest durations [210, 24, 120, 258, 150], answer lock on repeat -> 409 ALREADY_ANSWERED, and finish -> result)
        _, _, bz_s = cA.json("POST", "/api/attempts/start", {"mode": "blitz_sprint"})
        assert bz_s["totalQuestions"] == 25, f"Blitz sprint expected 25, got {bz_s}"
        bz_id, bz_n = bz_s["attemptId"], bz_s["sessionNonce"]
        _, _, bz_st = cA.json("GET", f"/api/attempts/{bz_id}/state", headers={"X-Attempt-Nonce": bz_n})
        bz_durs = [s.get("duration_sec") for s in bz_st.get("subtests", [])]
        assert bz_durs == [210, 24, 120, 258, 150], f"Expected proportional blitz durations [210,24,120,258,150], got {bz_durs}"
        bz_q0 = bz_st["questions"][0]
        st_ba1, _, bz_ans1 = cA.json("POST", f"/api/attempts/{bz_id}/answer", {"itemId": bz_q0["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": bz_n})
        assert st_ba1 == 200 and bz_ans1.get("explanation")
        st_ba2, _, bz_ans2 = cA.json("POST", f"/api/attempts/{bz_id}/answer", {"itemId": bz_q0["itemId"], "selectedDisplayKey": "B"}, headers={"X-Attempt-Nonce": bz_n})
        assert st_ba2 == 409 and bz_ans2.get("code") == "ALREADY_ANSWERED", f"Expected 409 ALREADY_ANSWERED in blitz, got {st_ba2} {bz_ans2}"
        st_bf, _, _ = cA.json("POST", f"/api/attempts/{bz_id}/finish", {}, headers={"X-Attempt-Nonce": bz_n})
        assert st_bf == 200
        st_br, _, bz_res = cA.json("GET", f"/api/attempts/{bz_id}/result?review=1")
        assert st_br == 200 and bz_res["attempt"]["answeredCount"] == 1

        # Scorable Subtes Drill check + Bookmark for Review Salah
        _, _, dr_s = cA.json("POST", "/api/attempts/start", {"mode": "subtes_drill", "sectionOrSubtest": "pot_tes2_numerik", "questionCount": 5})
        dr_id, dr_n = dr_s["attemptId"], dr_s["sessionNonce"]
        _, _, dr_st = cA.json("GET", f"/api/attempts/{dr_id}/state", headers={"X-Attempt-Nonce": dr_n})
        assert dr_st["activeSubtest"]["duration_sec"] == 120, f"Expected pot_tes2_numerik 5Q drill=120s, got {dr_st['activeSubtest']['duration_sec']}"
        for q in dr_st["questions"][:2]:
            cA.json("POST", f"/api/attempts/{dr_id}/answer", {"itemId": q["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": dr_n})
        st_bm, _, bm_res = cA.json("POST", f"/api/attempts/{dr_id}/bookmark", {"questionId": dr_st["questions"][0]["questionId"]})
        assert st_bm == 200 and bm_res["isBookmarked"] is True, f"Bookmark failed: {bm_res}"
        st_df, _, _ = cA.json("POST", f"/api/attempts/{dr_id}/finish", {}, headers={"X-Attempt-Nonce": dr_n})
        assert st_df == 200

        # Review Salah check (using bookmarked/wrong items)
        st_rv_s, _, rv_s = cA.json("POST", "/api/attempts/start", {"mode": "review_salah"})
        assert st_rv_s == 200 and rv_s["totalQuestions"] >= 1, f"Review salah start failed: {rv_s}"
        rv_id, rv_n = rv_s["attemptId"], rv_s["sessionNonce"]
        _, _, rv_st = cA.json("GET", f"/api/attempts/{rv_id}/state", headers={"X-Attempt-Nonce": rv_n})
        cA.json("POST", f"/api/attempts/{rv_id}/answer", {"itemId": rv_st["questions"][0]["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": rv_n})
        st_rv_f, _, _ = cA.json("POST", f"/api/attempts/{rv_id}/finish", {}, headers={"X-Attempt-Nonce": rv_n})
        assert st_rv_f == 200

        # Verify ALL Leaderboard tabs (akumulasi, flashcard, blitz, drill, review)
        _, _, lb_akum = cB.json("GET", "/api/leaderboard?tab=akumulasi")
        _, _, lb_fc = cB.json("GET", "/api/leaderboard?tab=flashcard")
        _, _, lb_bz_best = cB.json("GET", "/api/leaderboard?tab=blitz&view=best")
        _, _, lb_bz_att = cB.json("GET", "/api/leaderboard?tab=blitz&view=attempts")
        _, _, lb_dr_all = cB.json("GET", "/api/leaderboard?tab=drill")
        _, _, lb_dr_sub = cB.json("GET", "/api/leaderboard?tab=drill&subtest=pot_tes2_numerik")
        _, _, lb_rv = cB.json("GET", "/api/leaderboard?tab=review")

        ak_uA = next((e for e in lb_akum["entries"] if e["username"] == uA), None)
        assert ak_uA is not None, "User A missing from akumulasi leaderboard"
        mc = ak_uA.get("modeCounts", {})
        assert mc.get("flashcard", 0) >= 1 and mc.get("blitz_sprint", 0) >= 1 and mc.get("subtes_drill", 0) >= 1 and mc.get("review_salah", 0) >= 1, (
            f"Expected all played modes in akumulasi modeCounts, got {mc}"
        )
        assert any(e["username"] == uA for e in lb_fc["entries"]), "User A missing from flashcard leaderboard"
        assert any(e["username"] == uA for e in lb_bz_best["entries"]), "User A missing from blitz best leaderboard"
        assert any(e["username"] == uA for e in lb_bz_att["entries"]), "User A missing from blitz attempts leaderboard"
        assert any(e["username"] == uA for e in lb_dr_all["entries"]), "User A missing from drill leaderboard"
        assert any(e["username"] == uA for e in lb_dr_sub["entries"]), "User A missing from drill pot_tes2_numerik leaderboard"
        assert any(e["username"] == uA for e in lb_rv["entries"]), "User A missing from review leaderboard"

        # Verify ALL Profile /api/profile/me tabs (akumulasi, blitz, drill, review)
        st_pa, _, prof_ak = cA.json("GET", "/api/profile/me?tab=akumulasi")
        assert st_pa == 200 and prof_ak["summary"]["byMode"]["blitz_sprint"]["sessions"] >= 1
        assert prof_ak["summary"]["byMode"]["subtes_drill"]["sessions"] >= 3
        assert prof_ak["summary"]["byMode"]["review_salah"]["sessions"] >= 1
        assert len(prof_ak.get("recentAttempts", [])) >= 5
        for ptab in ("blitz", "drill", "review"):
            st_pt, _, prof_t = cA.json("GET", f"/api/profile/me?tab={ptab}")
            assert st_pt == 200 and prof_t["report"] is not None, f"Profile tab {ptab} missing report: {prof_t}"

        st_pub, _, pubA = cB.json("GET", f"/api/profiles/{uA}")
        assert st_pub == 200 and pubA["isOwnProfile"] is False
        assert pubA["tripatha"] is not None and len(pubA["tripatha"]["hollandCode"]) == 3
        pub_dump = json.dumps(pubA)
        for forbidden in ["scoreOverall", "scorePotensi", "scoreMansoskul", "scoreLiterasi", "jpmPercent", "nineBoxPos", "talentDna"]:
            assert forbidden not in pub_dump, f"PRIVACY LEAK: {forbidden} found in public profile!"

        # Offline Sync verification (guest rejected 401 -> User B server re-grade -> idempotent replay -> cross-user 403)
        st_ob, _, ob_data = guest.json("GET", "/api/offline-bank")
        assert st_ob == 200 and ob_data.get("totalQuestions", 0) == 3105, f"Offline bank failed: {st_ob}"
        mcq_qs = [q for q in ob_data["questions"] if q.get("question_type") not in ("sjt", "likert_dna", "riasec_pair") and q.get("correct_option")][:2]
        assert len(mcq_qs) == 2
        now_ms = int(time.time() * 1000)
        sync_att_id = f"off_att_e2e_{uuid4().hex[:12]}"
        sync_payload = {
            "clientAttemptId": sync_att_id,
            "mode": "flashcard",
            "setId": None,
            "subtestFilter": "scorable",
            "startedAt": now_ms - 15000,
            "finishedAt": now_ms,
            "subtests": [
                {
                    "subtest_idx": 0,
                    "subtest_id": "flashcard",
                    "section_code": "MIXED",
                    "title": "Flash Card Offline",
                    "is_scorable": 1,
                    "question_count": 2,
                    "duration_sec": 40,
                    "status": "completed",
                    "started_at": now_ms - 15000,
                    "completed_at": now_ms,
                }
            ],
            "items": [
                {
                    "id": f"off_itm_{idx}_{uuid4().hex[:8]}",
                    "subtest_idx": 0,
                    "item_order": idx,
                    "question_id": q["id"],
                    "option_map_json": json.dumps({"A": "A", "B": "B", "C": "C", "D": "D", "E": "E"}),
                    "selected_display_key": q["correct_option"],
                    "selected_canonical_key": q["correct_option"],
                    "response_ms": 4000,
                    "served_at": now_ms - 12000 + idx * 4000,
                    "answered_at": now_ms - 8000 + idx * 4000,
                }
                for idx, q in enumerate(mcq_qs)
            ],
            "bookmarks": [mcq_qs[0]["id"]],
        }
        st_sg, _, _ = guest.json("POST", "/api/attempts/sync-offline", sync_payload)
        assert st_sg == 401, f"Expected 401 for guest offline sync, got {st_sg}"
        st_sb1, _, sb1 = cB.json("POST", "/api/attempts/sync-offline", sync_payload)
        assert st_sb1 == 200 and sb1["alreadySynced"] is False and sb1["pointsTotal"] > 0, f"Offline sync failed: {st_sb1} {sb1}"
        st_sb2, _, sb2 = cB.json("POST", "/api/attempts/sync-offline", sync_payload)
        assert st_sb2 == 200 and sb2["alreadySynced"] is True, f"Idempotent sync check failed: {st_sb2} {sb2}"
        st_sa_hijack, _, _ = cA.json("POST", "/api/attempts/sync-offline", sync_payload)
        assert st_sa_hijack == 403, f"Expected 403 cross-user hijack protection, got {st_sa_hijack}"
        st_pb, _, prof_b = cB.json("GET", "/api/profile/me?tab=akumulasi")
        assert st_pb == 200 and any(a["id"] == sync_att_id for a in prof_b.get("recentAttempts", [])), "Synced offline attempt missing from User B profile"
        _, _, lb_fc2 = cA.json("GET", "/api/leaderboard?tab=flashcard")
        assert any(e["username"] == uB for e in lb_fc2["entries"]), "User B synced offline flashcard missing from leaderboard"

        # 8a2. Guest Offline Sync (asGuest: true) -> idempotent -> cross-guest 403 -> Guest Leaderboard -> upgrade to User B
        guest_off = Client()
        guest_off2 = Client()
        g_off_name = f"QA OffGuest {ts % 10000}"
        g_off_id_1 = f"off_att_gst1_{uuid4().hex[:10]}"
        g_off_payload_1 = {
            **sync_payload,
            "clientAttemptId": g_off_id_1,
            "asGuest": True,
            "guestName": g_off_name,
        }
        st_go1, _, go1 = guest_off.json("POST", "/api/attempts/sync-offline", g_off_payload_1)
        assert st_go1 == 200 and go1.get("isGuest") is True and go1.get("guestToken", "").startswith("gst_"), (
            f"Guest offline sync failed: {st_go1} {go1}"
        )
        g_off_tok = go1["guestToken"]
        st_go_rep, _, go_rep = guest_off.json("POST", "/api/attempts/sync-offline", g_off_payload_1)
        assert st_go_rep == 200 and go_rep.get("alreadySynced") is True, f"Guest offline idempotent replay failed: {go_rep}"
        st_go_hijack, _, _ = guest_off2.json("POST", "/api/attempts/sync-offline", g_off_payload_1)
        assert st_go_hijack == 403, f"Expected 403 cross-guest sync block, got {st_go_hijack}"

        _, _, lb_go_def = cA.json("GET", "/api/leaderboard?tab=flashcard")
        assert not any(e.get("name") == g_off_name for e in lb_go_def.get("entries", [])), "Offline guest leaked to user leaderboard!"
        _, _, lb_go_gst = cA.json("GET", "/api/leaderboard?tab=flashcard&participant=guest")
        assert any(e.get("name") == g_off_name for e in lb_go_gst.get("entries", [])), "Offline guest missing from guest leaderboard!"

        # User B upgrades guest-synced attempt directly via sync-offline with guestTokens
        xp_pre_upgrade = cB.json("GET", "/api/profile/me?tab=akumulasi")[2]["user"]["xp"]
        st_upg, _, upg_res = cB.json(
            "POST",
            "/api/attempts/sync-offline",
            {**g_off_payload_1, "asGuest": False, "guestTokens": [g_off_tok]},
        )
        assert st_upg == 200 and upg_res.get("claimedFromGuest") is True and upg_res.get("xpAwarded", 0) > 0, (
            f"Guest->User sync-offline upgrade failed: {st_upg} {upg_res}"
        )
        xp_post_upgrade = cB.json("GET", "/api/profile/me?tab=akumulasi")[2]["user"]["xp"]
        assert xp_post_upgrade > xp_pre_upgrade, "User B XP did not increase on guest->user sync-offline upgrade"
        _, _, lb_go_post = cA.json("GET", "/api/leaderboard?tab=flashcard&participant=guest")
        assert not any(e.get("name") == g_off_name for e in lb_go_post.get("entries", [])), "Claimed offline guest remained on guest leaderboard!"

        # Second guest offline attempt claimed via standard guest-claim endpoint
        g_off_id_2 = f"off_att_gst2_{uuid4().hex[:10]}"
        st_go2, _, go2 = guest_off.json(
            "POST",
            "/api/attempts/sync-offline",
            {**sync_payload, "clientAttemptId": g_off_id_2, "asGuest": True, "guestName": g_off_name},
            headers={"X-Guest-Token": g_off_tok},
        )
        assert st_go2 == 200 and go2.get("isGuest") is True
        st_prev_off, _, prev_off = cB.json("POST", "/api/attempts/guest-claim/preview", {"guestTokens": [g_off_tok]})
        assert st_prev_off == 200 and any(a["id"] == g_off_id_2 for a in prev_off.get("attempts", []))
        st_clm_off, _, clm_off = cB.json("POST", "/api/attempts/guest-claim", {"attemptIds": [g_off_id_2], "guestTokens": [g_off_tok]})
        assert st_clm_off == 200 and g_off_id_2 in clm_off.get("claimedIds", [])

        # 8b. Guest Leaderboard (custom guestName across modes) + X-Guest-Token local access + Login Guest Claim
        qa_guest_name = f"QA Guest {ts % 10000}"
        st_g2, _, g2_fc = guest2.json(
            "POST",
            "/api/attempts/start",
            {"mode": "flashcard", "sectionOrSubtest": "scorable", "questionCount": 12, "guestName": qa_guest_name},
        )
        assert st_g2 == 200 and g2_fc["isGuest"] is True and g2_fc.get("guestName") == qa_guest_name, f"Custom guest start failed: {g2_fc}"
        g2_tok = g2_fc["guestToken"]
        g2_fc_id, g2_fc_n = g2_fc["attemptId"], g2_fc["sessionNonce"]
        wrong_seen = False
        right_seen = False
        for c_i in range(12):
            _, _, g2_st = guest2.json("GET", f"/api/attempts/{g2_fc_id}/state", headers={"X-Attempt-Nonce": g2_fc_n})
            g2_card = g2_st["currentCard"]
            chosen_key = g2_card["options"][c_i % len(g2_card["options"])]["key"]
            _, _, g2_ans = guest2.json(
                "POST",
                f"/api/attempts/{g2_fc_id}/answer",
                {"itemId": g2_card["itemId"], "selectedDisplayKey": chosen_key},
                headers={"X-Attempt-Nonce": g2_fc_n},
            )
            if g2_ans.get("isCorrect"):
                right_seen = True
            else:
                wrong_seen = True
            if c_i < 11:
                guest2.json("POST", f"/api/attempts/{g2_fc_id}/next-card", {}, headers={"X-Attempt-Nonce": g2_fc_n})
            if wrong_seen and right_seen and c_i >= 2:
                break
        assert wrong_seen, "Failed to record at least 1 wrong guest answer for review_salah test"
        guest2.json("POST", f"/api/attempts/{g2_fc_id}/finish", {}, headers={"X-Attempt-Nonce": g2_fc_n})

        _, _, g2_bz = guest2.json("POST", "/api/attempts/start", {"mode": "blitz_sprint", "guestName": qa_guest_name})
        g2_bz_id, g2_bz_n = g2_bz["attemptId"], g2_bz["sessionNonce"]
        _, _, g2_bz_st = guest2.json("GET", f"/api/attempts/{g2_bz_id}/state", headers={"X-Attempt-Nonce": g2_bz_n})
        guest2.json("POST", f"/api/attempts/{g2_bz_id}/answer", {"itemId": g2_bz_st["questions"][0]["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": g2_bz_n})
        guest2.json("POST", f"/api/attempts/{g2_bz_id}/finish", {}, headers={"X-Attempt-Nonce": g2_bz_n})

        _, _, g2_dr = guest2.json("POST", "/api/attempts/start", {"mode": "subtes_drill", "sectionOrSubtest": "pot_tes2_numerik", "questionCount": 5, "guestName": qa_guest_name})
        g2_dr_id, g2_dr_n = g2_dr["attemptId"], g2_dr["sessionNonce"]
        _, _, g2_dr_st = guest2.json("GET", f"/api/attempts/{g2_dr_id}/state", headers={"X-Attempt-Nonce": g2_dr_n})
        guest2.json("POST", f"/api/attempts/{g2_dr_id}/answer", {"itemId": g2_dr_st["questions"][0]["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": g2_dr_n})
        guest2.json("POST", f"/api/attempts/{g2_dr_id}/finish", {}, headers={"X-Attempt-Nonce": g2_dr_n})

        st_g2_rv, _, g2_rv = guest2.json("POST", "/api/attempts/start", {"mode": "review_salah", "guestName": qa_guest_name})
        assert st_g2_rv == 200 and g2_rv["totalQuestions"] >= 1, f"Guest review_salah failed: {st_g2_rv} {g2_rv}"
        g2_rv_id, g2_rv_n = g2_rv["attemptId"], g2_rv["sessionNonce"]
        _, _, g2_rv_st = guest2.json("GET", f"/api/attempts/{g2_rv_id}/state", headers={"X-Attempt-Nonce": g2_rv_n})
        guest2.json("POST", f"/api/attempts/{g2_rv_id}/answer", {"itemId": g2_rv_st["questions"][0]["itemId"], "selectedDisplayKey": "A"}, headers={"X-Attempt-Nonce": g2_rv_n})
        guest2.json("POST", f"/api/attempts/{g2_rv_id}/finish", {}, headers={"X-Attempt-Nonce": g2_rv_n})

        # Verify guest appears cleanly across Guest & Combined (all) Leaderboard tabs, while excluded from default Login-only tab!
        for tab_base in (
            "/api/leaderboard?tab=akumulasi",
            "/api/leaderboard?tab=flashcard",
            "/api/leaderboard?tab=blitz&view=best",
            "/api/leaderboard?tab=blitz&view=attempts",
            "/api/leaderboard?tab=drill",
            "/api/leaderboard?tab=drill&subtest=pot_tes2_numerik",
            "/api/leaderboard?tab=review",
        ):
            _, _, lb_def = cA.json("GET", tab_base)
            assert lb_def.get("participant") == "user", f"Default participant must be 'user', got {lb_def.get('participant')}"
            assert all(not e.get("isGuest") for e in lb_def.get("entries", [])), f"Guest leaked to default user tab on {tab_base}"
            assert not any(e.get("name") == qa_guest_name for e in lb_def.get("entries", [])), (
                f"Guest {qa_guest_name} leaked to default login tab on {tab_base}"
            )

            _, _, g_lb = cA.json("GET", f"{tab_base}&participant=guest")
            assert g_lb.get("participant") == "guest"
            lb_dump = json.dumps(g_lb)
            assert "guest_token_hash" not in lb_dump, f"Leak check failed on {tab_base}&participant=guest"
            assert all(e.get("isGuest") is True for e in g_lb.get("entries", [])), f"Non-guest leaked into guest tab on {tab_base}"
            hit = next((e for e in g_lb.get("entries", []) if e.get("name") == qa_guest_name), None)
            assert hit is not None and hit.get("isGuest") is True and hit.get("username") == "" and hit.get("avatarValue") == "asn-16", (
                f"Expected guest {qa_guest_name} on {tab_base}&participant=guest, got {g_lb.get('entries', [])[:5]}"
            )

            _, _, all_lb = cA.json("GET", f"{tab_base}&participant=all")
            assert all_lb.get("participant") == "all"
            assert any(e.get("name") == qa_guest_name for e in all_lb.get("entries", [])), (
                f"Expected guest {qa_guest_name} in combined participant=all on {tab_base}"
            )
            assert any(e.get("username") == uA for e in all_lb.get("entries", [])), (
                f"Expected logged-in {uA} in combined participant=all on {tab_base}"
            )

        # Verify cookie-less local X-Guest-Token result access & IDOR protection
        cookieless_client = Client()
        st_cl_ok, _, cl_res = cookieless_client.json(
            "GET",
            f"/api/attempts/{g2_fc_id}/result?review=1",
            headers={"X-Guest-Token": g2_tok},
        )
        assert st_cl_ok == 200 and cl_res["isGuest"] is True and cl_res.get("guestName") == qa_guest_name and len(cl_res.get("reviewItems", [])) > 0, (
            f"Cookieless X-Guest-Token result access failed: {st_cl_ok} {cl_res}"
        )
        st_cl_deny, _, _ = Client().json("GET", f"/api/attempts/{g2_fc_id}/result?review=1")
        assert st_cl_deny == 403, f"Unauthenticated client must get 403 on guest result, got {st_cl_deny}"

        st_glk, _, glk_res = cookieless_client.json("POST", "/api/attempts/guest-lookup", {"guestTokens": [g2_tok]})
        assert st_glk == 200 and {a["id"] for a in glk_res.get("attempts", [])} >= {g2_fc_id, g2_bz_id, g2_dr_id, g2_rv_id}

        # Wrong-token claim must skip & leave ownership unchanged
        _, _, cB_prof_before = cB.json("GET", "/api/profile/me?tab=akumulasi")
        xp_before = cB_prof_before["user"]["xp"]
        st_bad_claim, _, bad_claim = cB.json(
            "POST",
            "/api/attempts/guest-claim",
            {"attemptIds": [g2_fc_id], "guestTokens": ["gst_wrongtoken000000000000"]},
        )
        assert st_bad_claim == 200 and bad_claim.get("claimedIds") == [] and g2_fc_id in bad_claim.get("skippedIds", [])

        # Preview & Claim all 4 guest attempts to User B
        st_prev, _, prev_res = cB.json("POST", "/api/attempts/guest-claim/preview", {"guestTokens": [g2_tok]})
        assert st_prev == 200 and {a["id"] for a in prev_res.get("attempts", [])} >= {g2_fc_id, g2_bz_id, g2_dr_id, g2_rv_id}

        st_claim, _, claim_res = cB.json(
            "POST",
            "/api/attempts/guest-claim",
            {"attemptIds": [g2_fc_id, g2_bz_id, g2_dr_id, g2_rv_id], "guestTokens": [g2_tok]},
        )
        assert st_claim == 200 and len(claim_res.get("claimedIds", [])) == 4 and claim_res.get("xpAdded", 0) > 0, (
            f"Guest claim failed: {st_claim} {claim_res}"
        )
        assert claim_res["user"]["xp"] > xp_before, "User B XP did not increase after guest claim"

        _, _, cB_prof_after = cB.json("GET", "/api/profile/me?tab=akumulasi")
        assert cB_prof_after.get("weakSpotCount", 0) >= 1, f"Expected claimed wrong items in weakSpotCount, got {cB_prof_after}"
        for tchk in (
            "/api/leaderboard?tab=akumulasi&participant=guest",
            "/api/leaderboard?tab=akumulasi&participant=all",
            "/api/leaderboard?tab=flashcard&participant=guest",
            "/api/leaderboard?tab=flashcard&participant=all",
        ):
            _, _, lb_post = cA.json("GET", tchk)
            assert not any(e.get("name") == qa_guest_name for e in lb_post.get("entries", [])), (
                f"Guest duplicate {qa_guest_name} remained on {tchk} after claim!"
            )

        print("[PASS] 7. Blitz/Drill/Review + All-Mode Leaderboard (inc. Guest) + Local X-Guest-Token + Guest Claim + Privacy + Offline Sync")

        # 8. Superadmin Access Control & SEO Guard
        st_sa_unauth, _, _ = Client().json("GET", "/api/admin/overview")
        assert st_sa_unauth == 401, f"Expected 401 on /api/admin/overview when logged out, got {st_sa_unauth}"
        assert regA["user"].get("role") == "user", f"Expected regular user role=='user', got {regA['user']}"
        st_sa_403, _, _ = cA.json("GET", "/api/admin/overview")
        assert st_sa_403 == 403, f"Expected 403 on /api/admin/overview for regular user, got {st_sa_403}"
        st_sa_esc, _, sa_esc_res = cA.json("PATCH", "/api/auth/profile", {"role": "superadmin", "is_disabled": False})
        assert st_sa_esc == 200 and sa_esc_res["user"].get("role") == "user", (
            f"Privilege escalation blocked failed: {sa_esc_res}"
        )
        st_sa_html, hdr_sa_html, _ = Client().req("GET", "/AsesmenProASN/admin")
        assert st_sa_html == 200 and "noindex" in hdr_sa_html.get("x-robots-tag", ""), (
            f"Expected 200 noindex on /AsesmenProASN/admin, got {st_sa_html} {hdr_sa_html}"
        )
        print("[PASS] 8. Superadmin Access Control (401 unauth, 403 regular user, no role escalation, /admin 200 noindex)")
        all_passed = True
    finally:
        for gcli, tok_val in ((guest, g_tok), (guest2, g2_tok), (guest_off, g_off_tok)):
            if gcli and tok_val:
                try:
                    gcli.json("DELETE", "/api/attempts/guest-session", {"guestTokens": [tok_val]})
                except Exception:
                    pass
        for cli in (cA, cB):
            try:
                st_del, _, _ = cli.json("DELETE", "/api/auth/me")
                if all_passed:
                    assert st_del == 200, f"Cleanup DELETE /api/auth/me failed: {st_del}"
            except Exception as exc:
                if all_passed:
                    raise
                print(f"[WARN] Cleanup failed for test user: {exc}")
        if all_passed:
            print("[PASS] 9. QA test accounts and QA guest sessions cleanly deleted")


if __name__ == "__main__":
    main()
