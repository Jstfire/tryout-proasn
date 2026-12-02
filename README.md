# ProASN Arena - Tryout Asesmen ProASN 2026

> projek iseng dari [Jstfire](https://github.com/Jstfire)

Platform tryout CAT independen dan gratis (`Rp 0`) untuk latihan persiapan **Asesmen Profiling ASN (ProASN) 2026**. Dibangun di atas React 19, Tailwind CSS v4, Vite 7, Hono (Cloudflare Workers), dan Cloudflare D1.

*Catatan: Portal ini adalah sarana latihan independen untuk pembelajaran pribadi, bukan situs resmi Badan Kepegawaian Negara (BKN) atau MyASN.*

## Fitur Utama

- **5 Paket Simulasi Penuh (5 x 531 = 2.655 soal unik):** Mengikuti struktur 15 subtes berantai berdurasi 150 menit dengan timer server independen dan pengacakan urutan soal/opsi per attempt:
  1. **Potensi Kognitif (280 soal):** Numerik (80), Figural Rotasi & Pencerminan (60), Figural Pola & Matriks (40), Verbal (50), Penalaran (50).
  2. **Kompetensi Manajerial & Sosial Kultural / Mansoskul (60 soal):** 9 kompetensi Permenpan RB dengan bobot Situational Judgment Test (SJT).
  3. **Literasi Digital (45 soal):** Digital Skills, Digital Culture, Digital Ethics, dan Digital Safety.
  4. **Tripatha Karier / RIASEC (56 butir):** Pemetaan Holland R-I-A-S-E-C dan jalur karier.
  5. **Talent DNA (90 butir):** 45 bakat alami dalam klaster Drive, Network, dan Action.
- **5 Mode Latihan:**
  - **Simulasi Penuh** + opsi **Langsung ke Pembahasan** (otomatis terblokir saat ujian paket yang sama sedang aktif).
  - **Flash Card Kilat** (20 detik per soal, langsung menampilkan soal, jawaban Anda, kunci terbaik, bobot SJT, pembahasan, dan jaminan anti-ulang).
  - **Blitz Sprint** (25 soal lintas 5 subtes cepat).
  - **Drill Fokus Per Subtes** (termasuk pengisian mandiri Tripatha RIASEC & Talent DNA).
  - **Review Soal Salah & Bookmark** (untuk akun login).
- **Rapor Ala MyASN BKN:**
  - `Detail Kompetensi` dengan header biru MyASN (`Manajerial & Sosiokultural` radar 9 sumbu skala `1-4` + kartu skor pastel + `Level Kompetensi` & `Nilai Kuantitatif` + panel lipat `Riwayat SIMTA` 4 desimal, `Literasi Digital` radar ganda & batang progres `/5`, serta `Emerging Skills`).
  - Indikator tambahan: Job-Person Match (JPM), Matriks 9 Kotak Manajemen Talenta, Psikogram Potensi, Heksagon RIASEC, dan Klaster Talent DNA.
- **Mode Guest, Akun Tanpa Verifikasi Email & Privasi Antar-Pengguna:**
  - Guest dapat langsung latihan dan melihat rapor di akhir sesi tanpa menu Profil.
  - Akun login mendukung Sidebar kiri, unggah avatar via Google Drive OAuth2, Leaderboard 3 kategori (Akumulasi, Simulasi Penuh, Flash Card) yang hanya menghitung subtes bernilai, serta halaman profil publik yang menyembunyikan seluruh skor numerik peserta lain (hanya menampilkan identitas & RIASEC).
- **Keamanan & SEO/GEO:**
  - Server-authoritative timer & option shuffle, `X-Attempt-Nonce`, `PBKDF2-SHA256`, CSP ketat (`script-src 'self'`), injeksi metadata & JSON-LD per rute di Edge melalui `HTMLRewriter`, serta `/robots.txt`, `/sitemap.xml`, dan `/llms.txt`.

## Pengembangan Lokal & Deploy

1. Salin konfigurasi contoh dan sesuaikan dengan akun Cloudflare Anda:
   ```bash
   cp wrangler.example.jsonc wrangler.jsonc
   cp .dev.vars.example .dev.vars
   ```
2. Pasang dependensi dan jalankan migrasi + seed D1:
   ```bash
   pnpm install
   pnpm dlx wrangler d1 migrations apply tryout-proasn-db --local
   ```
3. Jalankan server pengembangan atau build produksi:
   ```bash
   pnpm run dev
   pnpm run build
   pnpm run cf:deploy
   ```
4. Atur secrets Worker produksi via `wrangler secret put` sesuai daftar di `.dev.vars.example`.
