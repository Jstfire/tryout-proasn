export interface RouteSeoMeta {
  status: number;
  isIndexable: boolean;
  title: string;
  description: string;
  keywords: string;
  canonical: string;
  robots: string;
  xRobotsTag: string;
  ogType: string;
  jsonLd: Record<string, unknown>[];
  preHydrationHtml: string;
}

const ORIGIN = 'https://tryout.buseldata.com';
const OG_IMAGE = `${ORIGIN}/og-proasn.png`;

const BASE_KEYWORDS =
  'Tryout ProASN 2026, Asesmen Profiling ASN, Simulasi ProASN BKN gratis, Latihan Soal ProASN 16 subtes, Matriks 3x3 6 pilihan, Potensi 150 Komparasi Angka Figural, Mansoskul SJT 9+36, Literasi Digital Komdigi, Tripatha Karier RIASEC 48-48-60-12, Talent DNA ESQ, Rapor MyASN';

export const PROASN_FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Apakah Tryout ProASN di tryout.buseldata.com gratis dan bisa tanpa akun?',
    a: 'Ya, gratis sepenuhnya (Rp 0) dan mendukung Mode Guest tanpa pendaftaran maupun akun terdaftar (tanpa verifikasi email) serta Login Google.',
  },
  {
    q: 'Apa perbedaan platform ini dengan portal resmi MyASN BKN?',
    a: 'Portal ini adalah situs latihan independen (projek iseng dari Jstfire) untuk persiapan Asesmen Profiling ASN (ProASN) 2026, bukan situs resmi Badan Kepegawaian Negara (BKN).',
  },
  {
    q: 'Bagaimana struktur Simulasi Penuh ProASN 2026 di aplikasi ini?',
    a: 'Tersedia 5 paket unik (Paket A sampai E) mengikuti struktur proasn.bkn.go.id: 531 soal CAT BKN dalam 15 subtes (Potensi 270 soal/56 mnt, Mansoskul 9+36 soal/39 mnt, Literasi Digital 4x12 soal/24 mnt, Tripatha 48-48-60-12/18 mnt) ditambah 90 pernyataan slider Talent DNA (15 mnt) menjadi 621 butir dalam 152 menit (~2,5 jam, koridor SE Kepala BKN No. 6/2026 maks 180 mnt).',
  },
  {
    q: 'Apa keunggulan mode Flash Card Kilat adaptif?',
    a: 'Peserta tidak harus meluangkan waktu 152 menit penuh; seluruh 16 subtes (621 butir mencakup Potensi, Mansoskul, Literasi Digital, Tripatha RIASEC, dan Talent DNA) tampil berurutan satu soal per satu dengan soal diacak unik dari seluruh 5 paket (3.105 soal) tanpa pengulangan dalam satu sesi, waktu per soal menyesuaikan tempo resmi subtes Simulasi Penuh (5-53 detik per soal), pembahasan instan, boleh berpindah aplikasi setelah soal terjawab, serta dapat diakhiri kapan saja.',
  },
  {
    q: 'Bagaimana format rapor profil ala MyASN yang ditampilkan setelah selesai?',
    a: 'Rapor mencakup tampilan Detail Kompetensi (Manajerial dan Sosiokultural skala 1-4 beserta Nilai Kuantitatif dan Riwayat SIMTA 4 desimal, Literasi Digital skala 1-5), Job-Person Match (JPM), Pemetaan 9 Kotak Talenta, Psikogram Potensi, Tripatha Karier RIASEC, serta Talent DNA.',
  },
];

const PREHYDRATION_NAV = `<header><nav aria-label="Navigasi Portal ProASN"><a href="/">Hub Tryout BuselData</a> | <a href="/AsesmenProASN">Beranda ProASN</a> | <a href="/AsesmenProASN/simulasi">5 Paket Simulasi Penuh</a> | <a href="/AsesmenProASN/subtes">Drill 16 Subtes &amp; RIASEC</a> | <a href="/AsesmenProASN/leaderboard">Papan Peringkat</a> | <a href="/AsesmenProASN/simulasi/set_1/pembahasan">Pembahasan Paket A</a></nav></header>`;

const SOFTWARE_APP_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ProASN Arena - Tryout Asesmen ProASN 2026',
  alternateName: 'Tryout BuselData ProASN',
  url: `${ORIGIN}/AsesmenProASN`,
  applicationCategory: 'EducationalApplication',
  operatingSystem: 'Web',
  inLanguage: 'id-ID',
  isAccessibleForFree: true,
  offers: {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'IDR',
  },
  creator: {
    '@type': 'Person',
    name: 'Jstfire',
    url: 'https://github.com/Jstfire',
  },
  featureList: [
    '5 Paket Simulasi Penuh (5 x 621 = 3.105 soal unik) dengan 16 subtes berantai resmi BKN 152 menit',
    'Flash Card Kilat tempo adaptif sesuai Simulasi Penuh (5-53 detik/soal) anti-ulang dengan pembahasan instan',
    'Rapor Detail Kompetensi ala MyASN BKN (Mansoskul /4, SIMTA 4 desimal, Literasi Digital /5, JPM, 9-Box, RIASEC, Talent DNA)',
    'Mode Guest tanpa wajib daftar dan Leaderboard 6 kategori (Akumulasi Total, Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, Review Salah)',
  ],
};

function makeBreadcrumbs(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: it.name,
      item: it.url,
    })),
  };
}

function makeWebPageLd(name: string, description: string, url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name,
    description,
    url,
    inLanguage: 'id-ID',
    dateModified: '2026-12-02',
    isPartOf: {
      '@type': 'WebSite',
      name: 'Tryout BuselData - ProASN Arena',
      url: `${ORIGIN}/`,
    },
  };
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveCanonicalRedirect(url: URL): string | null {
  const { pathname, search } = url;

  // Never alter asset/file endpoints
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/assets/') ||
    pathname.startsWith('/brand/') ||
    /\/[^/]+\.[a-z0-9]{1,8}$/i.test(pathname)
  ) {
    return null;
  }

  let normalized = pathname;
  if (normalized.length > 1 && normalized.endsWith('/')) {
    normalized = normalized.replace(/\/+$/, '') || '/';
  }

  // Canonicalize case on /AsesmenProASN prefix
  const lower = normalized.toLowerCase();
  if (lower === '/asesmenproasn' && normalized !== '/AsesmenProASN') {
    normalized = '/AsesmenProASN';
  } else if (lower.startsWith('/asesmenproasn/') && !normalized.startsWith('/AsesmenProASN/')) {
    normalized = '/AsesmenProASN' + normalized.slice('/AsesmenProASN'.length);
  }

  if (normalized !== pathname) {
    const dest = new URL(url.toString());
    dest.pathname = normalized;
    dest.search = search;
    return dest.toString();
  }
  return null;
}

export function resolveRouteSeoMeta(pathname: string): RouteSeoMeta {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const robotsAllow = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  // Private session / auth routes
  if (
    cleanPath === '/AsesmenProASN/login' ||
    cleanPath === '/AsesmenProASN/register' ||
    cleanPath === '/AsesmenProASN/profil' ||
    cleanPath === '/AsesmenProASN/admin' ||
    /^\/AsesmenProASN\/exam\/[A-Za-z0-9_-]{4,80}$/.test(cleanPath) ||
    /^\/AsesmenProASN\/hasil\/[A-Za-z0-9_-]{4,80}$/.test(cleanPath)
  ) {
    const isAdminRoute = cleanPath === '/AsesmenProASN/admin';
    return {
      status: 200,
      isIndexable: false,
      title: isAdminRoute ? 'Panel Superadmin | ProASN Arena' : 'Sesi & Akun | ProASN Arena',
      description: isAdminRoute
        ? 'Panel kendali Superadmin Tryout Asesmen ProASN 2026.'
        : 'Halaman sesi latihan atau akun peserta Tryout Asesmen ProASN 2026.',
      keywords: BASE_KEYWORDS,
      canonical: `${ORIGIN}${cleanPath}`,
      robots: 'noindex, nofollow',
      xRobotsTag: 'noindex, nofollow',
      ogType: 'website',
      jsonLd: [],
      preHydrationHtml: `<main><h1>ProASN Arena</h1><p>Memuat halaman sesi.</p></main>`,
    };
  }

  // Public profile route (/AsesmenProASN/profil/:username)
  if (/^\/AsesmenProASN\/profil\/[A-Za-z0-9_.-]{2,40}$/.test(cleanPath)) {
    return {
      status: 200,
      isIndexable: false,
      title: 'Profil Publik RIASEC Peserta | ProASN Arena',
      description: 'Pemetaan minat Tripatha Karier RIASEC peserta Tryout Asesmen ProASN 2026.',
      keywords: BASE_KEYWORDS,
      canonical: `${ORIGIN}${cleanPath}`,
      robots: 'noindex, follow',
      xRobotsTag: 'noindex, follow',
      ogType: 'profile',
      jsonLd: [],
      preHydrationHtml: `<main><h1>Profil Publik Tripatha Karier RIASEC</h1><p>Hanya menampilkan identitas dan pemetaan minat RIASEC.</p></main>`,
    };
  }

  // Pembahasan per set (/AsesmenProASN/simulasi/:setId/pembahasan)
  const pembMatch = cleanPath.match(/^\/AsesmenProASN\/simulasi\/(set_[1-5])\/pembahasan$/);
  if (pembMatch) {
    const setId = pembMatch[1];
    const pkgLetter = ({ set_1: 'A', set_2: 'B', set_3: 'C', set_4: 'D', set_5: 'E' } as Record<string, string>)[setId] || setId;
    const title = `Pembahasan Soal ProASN 2026 Paket ${pkgLetter} (621 Butir & Kunci Jawaban) | ProASN Arena`;
    const description = `Pelajari pembahasan lengkap 621 butir soal ProASN Paket ${pkgLetter} dalam 16 subtes (Potensi 270 soal termasuk 150 Komparasi Angka, Mansoskul 45 SJT, Literasi Digital 48 soal, Tripatha 168 butir, Talent DNA 90 butir) beserta kunci dan bobot SJT.`;
    const canonical = `${ORIGIN}${cleanPath}`;
    return {
      status: 200,
      isIndexable: true,
      title,
      description,
      keywords: `Pembahasan ProASN Paket ${pkgLetter}, Kunci Jawaban ProASN 2026, ${BASE_KEYWORDS}`,
      canonical,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'article',
      jsonLd: [
        makeWebPageLd(title, description, canonical),
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Simulasi Penuh', url: `${ORIGIN}/AsesmenProASN/simulasi` },
          { name: `Pembahasan Paket ${pkgLetter}`, url: canonical },
        ]),
      ],
      preHydrationHtml: `${PREHYDRATION_NAV}<main><h1>Pembahasan Lengkap Tryout ProASN 2026 Paket ${pkgLetter}</h1><p>${escapeHtmlText(description)}</p><section><h2>Cakupan 16 Subtes Paket ${pkgLetter}</h2><ul><li>01. Potensi Kognitif (270 soal / 56 mnt): Verbal, Numerik, 150 Komparasi Angka, Figural Rotasi &amp; Pola</li><li>02. Kompetensi Mansoskul (45 soal / 39 mnt): Manajerial (36) &amp; Sosial Kultural (9) SJT 3 opsi</li><li>03. Literasi Digital ASN (48 soal / 24 mnt): Digital Skills, Culture, Ethics, Safety (4 x 12)</li><li>04. Tripatha Karier RIASEC (168 butir / 18 mnt) &amp; 05. Talent DNA (90 butir / 15 mnt)</li></ul></section></main>`,
    };
  }

  // /AsesmenProASN/simulasi
  if (cleanPath === '/AsesmenProASN/simulasi') {
    const title = '5 Paket Simulasi Penuh ProASN 2026 (621 Butir / 16 Subtes) | ProASN Arena';
    const description =
      'Pilih 5 paket unik simulasi CAT Profiling ASN 2026 (3.105 soal unik dalam 16 subtes resmi BKN 152 menit) lengkap dengan timer server per subtes atau langsung pelajari pembahasan setiap paket secara gratis.';
    const canonical = `${ORIGIN}/AsesmenProASN/simulasi`;
    return {
      status: 200,
      isIndexable: true,
      title,
      description,
      keywords: `Simulasi Penuh ProASN, 5 Paket ProASN 16 Subtes, ${BASE_KEYWORDS}`,
      canonical,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        makeWebPageLd(title, description, canonical),
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Simulasi Penuh', url: canonical },
        ]),
      ],
      preHydrationHtml: `${PREHYDRATION_NAV}<main><h1>Simulasi Penuh Asesmen ProASN 2026 (5 Paket x 621 Butir / 16 Subtes)</h1><p>${escapeHtmlText(description)}</p><ul><li><a href="/AsesmenProASN/simulasi/set_1/pembahasan">Paket Simulasi A - Pembahasan Lengkap</a></li><li><a href="/AsesmenProASN/simulasi/set_2/pembahasan">Paket Simulasi B - Pembahasan Lengkap</a></li><li><a href="/AsesmenProASN/simulasi/set_3/pembahasan">Paket Simulasi C - Pembahasan Lengkap</a></li><li><a href="/AsesmenProASN/simulasi/set_4/pembahasan">Paket Simulasi D - Pembahasan Lengkap</a></li><li><a href="/AsesmenProASN/simulasi/set_5/pembahasan">Paket Simulasi E - Pembahasan Lengkap</a></li></ul></main>`,
    };
  }

  // /AsesmenProASN/subtes
  if (cleanPath === '/AsesmenProASN/subtes') {
    const title = 'Drill 16 Subtes ProASN, Tripatha Karier RIASEC & Talent DNA | ProASN Arena';
    const description =
      'Latih fokus 16 subtes ProASN (5 subtes Potensi termasuk Matriks 3x3 & 150 Komparasi Angka, 2 subtes Mansoskul 9+36 SJT, 4 Pilar Literasi Digital) serta isi instrumen Tripatha RIASEC 48-48-60-12 & slider 90 Talent DNA.';
    const canonical = `${ORIGIN}/AsesmenProASN/subtes`;
    return {
      status: 200,
      isIndexable: true,
      title,
      description,
      keywords: `Drill Subtes ProASN, Tripatha RIASEC ASN, Talent DNA BKN, ${BASE_KEYWORDS}`,
      canonical,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        makeWebPageLd(title, description, canonical),
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Drill Subtes & Instrumen', url: canonical },
        ]),
      ],
      preHydrationHtml: `${PREHYDRATION_NAV}<main><h1>Drill 16 Subtes ProASN, Tripatha RIASEC &amp; Talent DNA</h1><p>${escapeHtmlText(description)}</p></main>`,
    };
  }

  // /AsesmenProASN/leaderboard
  if (cleanPath === '/AsesmenProASN/leaderboard') {
    const title = 'Papan Peringkat Nasional Tryout ProASN 2026 | ProASN Arena';
    const description =
      'Pantau peringkat Akumulasi Total, Simulasi Penuh per paket A-E, Flash Card, Blitz Sprint, Drill Subtes, dan Review Soal Salah berdasarkan subtes bernilai (Potensi, Mansoskul, Literasi Digital) dengan perlindungan privasi peserta.';
    const canonical = `${ORIGIN}/AsesmenProASN/leaderboard`;
    return {
      status: 200,
      isIndexable: true,
      title,
      description,
      keywords: `Peringkat Tryout ProASN, Leaderboard ASN, ${BASE_KEYWORDS}`,
      canonical,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        makeWebPageLd(title, description, canonical),
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Papan Peringkat', url: canonical },
        ]),
      ],
      preHydrationHtml: `${PREHYDRATION_NAV}<main><h1>Papan Peringkat Nasional ProASN 2026</h1><p>${escapeHtmlText(description)}</p></main>`,
    };
  }

  // /AsesmenProASN (primary ProASN landing)
  if (cleanPath === '/AsesmenProASN') {
    const title = 'Tryout Asesmen ProASN 2026 Gratis (16 Subtes BKN & Rapor ala MyASN)';
    const description =
      'Latihan Tryout Asesmen Profiling ASN (ProASN) 2026 gratis: 5 paket simulasi 621 butir (531 soal CAT BKN + 90 slider Talent DNA) dalam 16 subtes resmi BKN 152 menit (3.105 soal unik), Flash Card tempo adaptif, Mansoskul, Literasi Digital, RIASEC & rapor ala MyASN.';
    const canonical = `${ORIGIN}/AsesmenProASN`;
    return {
      status: 200,
      isIndexable: true,
      title,
      description,
      keywords: BASE_KEYWORDS,
      canonical,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'ProASN Arena - Tryout BuselData',
          alternateName: ['Tryout BuselData', 'Tryout Asesmen ProASN 2026'],
          url: `${ORIGIN}/`,
          inLanguage: 'id-ID',
        },
        makeWebPageLd(title, description, canonical),
        SOFTWARE_APP_LD,
        {
          '@context': 'https://schema.org',
          '@type': 'Course',
          name: 'Simulasi & Latihan Asesmen Profiling ASN (ProASN) 2026',
          description:
            'Bank latihan 3.105 soal unik dalam 5 paket x 621 butir (531 soal 4 komponen inti + 90 Talent DNA) mencakup Potensi Kognitif (270 soal), Mansoskul (45 soal), Literasi Digital (48 soal), Tripatha Karier RIASEC (168 butir), dan Talent DNA (90 butir). Portal latihan independen (bukan situs resmi BKN).',
          provider: {
            '@type': 'Person',
            name: 'Jstfire',
            url: 'https://github.com/Jstfire',
          },
          isAccessibleForFree: true,
        },
        {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: PROASN_FAQ_ITEMS.map((item) => ({
            '@type': 'Question',
            name: item.q,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.a,
            },
          })),
        },
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN 2026', url: canonical },
        ]),
      ],
      preHydrationHtml: `${PREHYDRATION_NAV}<main>
<h1>Tryout Asesmen ProASN 2026 Gratis - Simulasi 16 Subtes BKN &amp; Rapor ala MyASN</h1>
<p>Portal latihan independen gratis (projek iseng dari <a href="https://github.com/Jstfire">Jstfire</a>, bukan situs resmi BKN) dengan bank soal 3.105 soal unik dalam 5 paket x 621 butir dan 16 subtes berantai berbatas waktu server (152 menit), Mode Guest tanpa wajib daftar, Flash Card tempo adaptif (5-53 detik/soal sesuai subtes) anti-ulang, dan pemetaan JPM, 9-Box Talenta, Mansoskul skala 4, Literasi Digital, Tripatha RIASEC, serta Talent DNA.</p>
<section><h2>Struktur 5 Bagian Utama ProASN (531 Soal CAT BKN + 90 Talent DNA = 621 Butir / 152 Menit)</h2>
<ul>
<li>1. Potensi Kognitif: 270 soal / 56 mnt (Matriks 3x3 6-pilihan 20, Numerik Dasar 30, Komparasi Cepat 150, Figural Rotasi 30, Pola Visual &amp; Verbal 40).</li>
<li>2. Kompetensi Manajerial dan Sosial Kultural (Mansoskul): 45 soal / 39 mnt (Sub Tes I Sosial Kultural 9, Sub Tes II Manajerial 36).</li>
<li>3. Literasi Digital ASN: 48 soal / 24 mnt (4 pilar x 12: Digital Skills, Culture, Ethics, Safety).</li>
<li>4. Tripatha Karier (RIASEC): 168 butir / 18 mnt (48 Aktivitas, 48 Keterampilan, 60 Pekerjaan, 12 Estimasi Diri).</li>
<li>5. Talent DNA (ESQ Handoff): 90 pernyataan / 15 mnt (slider 0%-100%, 45 bakat alami klaster Drive, Network, Action).</li>
</ul></section>
<section><h2>Pertanyaan Umum</h2>${PROASN_FAQ_ITEMS.map((it) => `<h3>${escapeHtmlText(it.q)}</h3><p>${escapeHtmlText(it.a)}</p>`).join('')}</section>
</main>`,
    };
  }

  // Root Hub route (/)
  if (cleanPath === '/') {
    const title = 'Tryout BuselData | Portal Tryout CAT Asesmen ProASN 2026 Gratis';
    const description =
      'Portal tryout CAT independen gratis untuk Asesmen Profiling ASN (ProASN) 2026: 3.105 soal unik (5 paket x 621 butir dalam 16 subtes resmi BKN 152 menit), Flash Card tempo adaptif, pembahasan, dan rapor profil ala MyASN. Projek iseng dari Jstfire.';
    const canonical = `${ORIGIN}/`;
    return {
      status: 200,
      isIndexable: true,
      title,
      description,
      keywords: BASE_KEYWORDS,
      canonical,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'Tryout BuselData - ProASN Arena',
          alternateName: ['ProASN Arena', 'Tryout ProASN 2026'],
          url: canonical,
          inLanguage: 'id-ID',
        },
        makeWebPageLd(title, description, canonical),
        SOFTWARE_APP_LD,
      ],
      preHydrationHtml: `${PREHYDRATION_NAV}<main>
<h1>Latihan CAT Asesmen ASN, terukur dan gratis.</h1>
<p>${escapeHtmlText(description)}</p>
<p>Portal latihan independen (bukan situs resmi BKN) dengan Mode Guest gratis dan akun terdaftar tanpa verifikasi email.</p>
<a href="/AsesmenProASN">Masuk Asesmen ProASN</a>
</main>`,
    };
  }

  // Unknown route: genuine 404 + noindex (eliminates Soft-404)
  return {
    status: 404,
    isIndexable: false,
    title: 'Halaman Tidak Ditemukan (404) | ProASN Arena',
    description: 'Halaman yang Anda cari tidak tersedia di Tryout BuselData ProASN Arena.',
    keywords: BASE_KEYWORDS,
    canonical: `${ORIGIN}/AsesmenProASN`,
    robots: 'noindex, nofollow',
    xRobotsTag: 'noindex, nofollow',
    ogType: 'website',
    jsonLd: [],
    preHydrationHtml: `${PREHYDRATION_NAV}<main><h1>Halaman Tidak Ditemukan (404)</h1><p>URL tidak tersedia. Silakan kembali ke <a href="/AsesmenProASN">Beranda ProASN Arena</a>.</p></main>`,
  };
}

export function buildMetaHeadHtml(meta: RouteSeoMeta): string {
  const esc = escapeHtmlText;
  const ldScripts = meta.jsonLd
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`)
    .join('\n    ');
  const hreflangLinks = meta.isIndexable
    ? `\n    <link rel="alternate" hreflang="id-ID" href="${esc(meta.canonical)}" />\n    <link rel="alternate" hreflang="x-default" href="${esc(meta.canonical)}" />`
    : '';
  return `<title>${esc(meta.title)}</title>
    <meta name="description" content="${esc(meta.description)}" />
    <meta name="keywords" content="${esc(meta.keywords)}" />
    <meta name="robots" content="${esc(meta.robots)}" />
    <meta name="googlebot" content="${esc(meta.robots)}" />
    <link rel="canonical" href="${esc(meta.canonical)}" />${hreflangLinks}
    <meta property="og:locale" content="id_ID" />
    <meta property="og:site_name" content="ProASN Arena - Tryout BuselData" />
    <meta property="og:type" content="${esc(meta.ogType)}" />
    <meta property="og:title" content="${esc(meta.title)}" />
    <meta property="og:description" content="${esc(meta.description)}" />
    <meta property="og:url" content="${esc(meta.canonical)}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Tryout Asesmen ProASN 2026 - 5 Paket 16 Subtes BKN dan Rapor ala MyASN" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(meta.title)}" />
    <meta name="twitter:description" content="${esc(meta.description)}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    ${ldScripts}`;
}
