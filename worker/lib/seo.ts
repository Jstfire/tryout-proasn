export interface RouteSeoMeta {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  xRobotsTag: string;
  ogType: string;
  jsonLd: Record<string, unknown>[];
  preHydrationHtml: string;
}

const ORIGIN = 'https://tryout.buseldata.com';
const OG_IMAGE = `${ORIGIN}/og-proasn.png`;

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
    a: 'Tersedia 5 paket unik (Paket A sampai E) masing-masing 531 soal dalam 15 subtes berantai berdurasi 150 menit (Potensi 280 soal, Mansoskul 60 soal, Literasi Digital 45 soal, Tripatha RIASEC 56 butir, Talent DNA 90 butir) dengan timer server independen per subtes.',
  },
  {
    q: 'Apa keunggulan mode Flash Card Kilat 20 detik per soal?',
    a: 'Peserta tidak harus meluangkan waktu 150 menit penuh; soal tampil satu per satu dengan batas waktu server 20 detik per soal, langsung menampilkan jawaban Anda, kunci terbaik, bobot SJT, serta pembahasan, dan tidak mengulang soal yang sudah pernah tampil.',
  },
  {
    q: 'Bagaimana format rapor profil ala MyASN yang ditampilkan setelah selesai?',
    a: 'Rapor mencakup tampilan Detail Kompetensi (Manajerial dan Sosiokultural skala 1-4 beserta Nilai Kuantitatif dan Riwayat SIMTA 4 desimal, Literasi Digital skala 1-5), Job-Person Match (JPM), Pemetaan 9 Kotak Talenta, Psikogram Potensi, Tripatha Karier RIASEC, serta Talent DNA.',
  },
];

const SOFTWARE_APP_LD = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'ProASN Arena - Tryout Asesmen ProASN 2026',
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
    '5 Paket Simulasi Penuh (5 x 531 = 2.655 soal unik) dengan 15 subtes berantai 150 menit',
    'Flash Card Kilat 20 detik per soal anti-ulang dengan pembahasan instan',
    'Rapor Detail Kompetensi ala MyASN BKN (Mansoskul /4, SIMTA 4 desimal, Literasi Digital /5, JPM, 9-Box, RIASEC, Talent DNA)',
    'Mode Guest tanpa wajib daftar dan Leaderboard 3 kategori untuk akun login',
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

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function resolveRouteSeoMeta(pathname: string): RouteSeoMeta {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const robotsAllow = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  // Private session / auth routes
  if (
    cleanPath === '/AsesmenProASN/login' ||
    cleanPath === '/AsesmenProASN/register' ||
    cleanPath === '/AsesmenProASN/profil' ||
    cleanPath.startsWith('/AsesmenProASN/exam/') ||
    cleanPath.startsWith('/AsesmenProASN/hasil/')
  ) {
    return {
      title: 'Sesi & Akun | ProASN Arena',
      description: 'Halaman sesi latihan atau akun peserta Tryout Asesmen ProASN 2026.',
      canonical: `${ORIGIN}${cleanPath}`,
      robots: 'noindex, nofollow',
      xRobotsTag: 'noindex, nofollow',
      ogType: 'website',
      jsonLd: [],
      preHydrationHtml: `<main><h1>ProASN Arena</h1><p>Memuat halaman sesi.</p></main>`,
    };
  }

  // Public profile route (/AsesmenProASN/profil/:username)
  if (cleanPath.startsWith('/AsesmenProASN/profil/')) {
    return {
      title: 'Profil Publik RIASEC Peserta | ProASN Arena',
      description: 'Pemetaan minat Tripatha Karier RIASEC peserta Tryout Asesmen ProASN 2026.',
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
    const title = `Pembahasan Soal ProASN 2026 Paket ${pkgLetter} (531 Soal & Kunci Jawaban) | ProASN Arena`;
    const description = `Pelajari pembahasan lengkap 531 soal ProASN Paket ${pkgLetter} per subtes (Potensi Numerik, Figural, Verbal, Penalaran, Mansoskul, Literasi Digital, Tripatha RIASEC, Talent DNA) lengkap dengan kunci dan bobot SJT.`;
    return {
      title,
      description,
      canonical: `${ORIGIN}${cleanPath}`,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'article',
      jsonLd: [
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Simulasi Penuh', url: `${ORIGIN}/AsesmenProASN/simulasi` },
          { name: `Pembahasan Paket ${pkgLetter}`, url: `${ORIGIN}${cleanPath}` },
        ]),
      ],
      preHydrationHtml: `<main><h1>Pembahasan Lengkap Tryout ProASN 2026 Paket ${pkgLetter}</h1><p>${escapeHtmlText(description)}</p></main>`,
    };
  }

  // /AsesmenProASN/simulasi
  if (cleanPath === '/AsesmenProASN/simulasi') {
    const title = '5 Paket Simulasi Penuh ProASN 2026 (531 Soal / 15 Subtes) | ProASN Arena';
    const description =
      'Pilih 5 paket unik simulasi CAT Profiling ASN 2026 (2.655 soal unik) lengkap dengan timer server per subtes atau langsung pelajari pembahasan setiap paket secara gratis.';
    return {
      title,
      description,
      canonical: `${ORIGIN}/AsesmenProASN/simulasi`,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Simulasi Penuh', url: `${ORIGIN}/AsesmenProASN/simulasi` },
        ]),
      ],
      preHydrationHtml: `<main><h1>Simulasi Penuh Asesmen ProASN 2026 (5 Paket x 531 Soal)</h1><p>${escapeHtmlText(description)}</p></main>`,
    };
  }

  // /AsesmenProASN/subtes
  if (cleanPath === '/AsesmenProASN/subtes') {
    const title = 'Drill 15 Subtes ProASN, Tripatha Karier RIASEC & Talent DNA | ProASN Arena';
    const description =
      'Latih fokus 15 subtes ProASN (Potensi Numerik, Figural, Verbal, Penalaran, 9 Kompetensi Mansoskul, 4 Pilar Literasi Digital) serta isi instrumen Tripatha RIASEC & 45 Talent DNA secara mandiri.';
    return {
      title,
      description,
      canonical: `${ORIGIN}/AsesmenProASN/subtes`,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Drill Subtes & Instrumen', url: `${ORIGIN}/AsesmenProASN/subtes` },
        ]),
      ],
      preHydrationHtml: `<main><h1>Drill 15 Subtes ProASN, Tripatha RIASEC & Talent DNA</h1><p>${escapeHtmlText(description)}</p></main>`,
    };
  }

  // /AsesmenProASN/leaderboard
  if (cleanPath === '/AsesmenProASN/leaderboard') {
    const title = 'Papan Peringkat Nasional Tryout ProASN 2026 | ProASN Arena';
    const description =
      'Pantau peringkat akumulasi, simulasi penuh per paket A-E, dan Flash Card berdasarkan subtes bernilai (Potensi, Mansoskul, Literasi Digital) dengan perlindungan privasi peserta.';
    return {
      title,
      description,
      canonical: `${ORIGIN}/AsesmenProASN/leaderboard`,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        makeBreadcrumbs([
          { name: 'Hub', url: `${ORIGIN}/` },
          { name: 'Asesmen ProASN', url: `${ORIGIN}/AsesmenProASN` },
          { name: 'Papan Peringkat', url: `${ORIGIN}/AsesmenProASN/leaderboard` },
        ]),
      ],
      preHydrationHtml: `<main><h1>Papan Peringkat Nasional ProASN 2026</h1><p>${escapeHtmlText(description)}</p></main>`,
    };
  }

  // /AsesmenProASN (primary ProASN landing)
  if (cleanPath === '/AsesmenProASN') {
    const title = 'Tryout Asesmen ProASN 2026 Gratis (531 Soal CAT & Rapor ala MyASN)';
    const description =
      'Latihan Tryout Asesmen Profiling ASN (ProASN) 2026 gratis: 5 paket simulasi 531 soal dalam 15 subtes (2.655 soal unik), Flash Card 20 detik anti-ulang, Mansoskul, Literasi Digital, RIASEC, Talent DNA & rapor ala MyASN.';
    return {
      title,
      description,
      canonical: `${ORIGIN}/AsesmenProASN`,
      robots: robotsAllow,
      xRobotsTag: robotsAllow,
      ogType: 'website',
      jsonLd: [
        {
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: 'ProASN Arena - Tryout BuselData',
          url: `${ORIGIN}/`,
          inLanguage: 'id-ID',
        },
        SOFTWARE_APP_LD,
        {
          '@context': 'https://schema.org',
          '@type': 'Course',
          name: 'Simulasi & Latihan Asesmen Profiling ASN (ProASN) 2026',
          description:
            'Bank latihan 2.655 soal unik dalam 5 paket x 531 soal mencakup Potensi Kognitif (280 soal), Mansoskul (60 soal), Literasi Digital (45 soal), Tripatha Karier RIASEC (56 butir), dan Talent DNA (90 butir). Portal latihan independen (bukan situs resmi BKN).',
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
          { name: 'Asesmen ProASN 2026', url: `${ORIGIN}/AsesmenProASN` },
        ]),
      ],
      preHydrationHtml: `<main>
<h1>Tryout Asesmen ProASN 2026 Gratis - Simulasi 531 Soal & Rapor ala MyASN</h1>
<p>Portal latihan independen gratis (projek iseng dari <a href="https://github.com/Jstfire">Jstfire</a>, bukan situs resmi BKN) dengan bank soal 2.655 soal unik dalam 5 paket x 531 soal dan 15 subtes berantai berbatas waktu server, Mode Guest tanpa wajib daftar, Flash Card 20 detik anti-ulang, dan pemetaan JPM, 9-Box Talenta, Mansoskul skala 4, Literasi Digital, Tripatha RIASEC, serta Talent DNA.</p>
<section><h2>Struktur 5 Bagian Utama ProASN (531 Soal / 150 Menit per Paket)</h2>
<ul>
<li>1. Potensi Kognitif: 280 soal (Numerik 80, Figural Rotasi 60, Figural Pola 40, Verbal 50, Penalaran 50).</li>
<li>2. Kompetensi Manajerial dan Sosial Kultural (Mansoskul): 60 soal (9 kompetensi, skala 1-4 dan Rekap SIMTA).</li>
<li>3. Literasi Digital ASN: 45 soal (4 pilar: Digital Culture, Digital Ethic, Digital Safety, Digital Skill).</li>
<li>4. Tripatha Karier (RIASEC): 56 butir pemetaan minat kerja R-I-A-S-E-C dan jalur karier.</li>
<li>5. Talent DNA: 90 butir pemetaan 45 bakat alami dalam klaster Drive, Network, Action.</li>
</ul></section>
<section><h2>Pertanyaan Umum</h2>${PROASN_FAQ_ITEMS.map((it) => `<h3>${escapeHtmlText(it.q)}</h3><p>${escapeHtmlText(it.a)}</p>`).join('')}</section>
</main>`,
    };
  }

  // Default Hub route (/)
  const title = 'Tryout BuselData | Portal Tryout CAT Asesmen ProASN 2026 Gratis';
  const description =
    'Portal tryout CAT independen gratis untuk Asesmen Profiling ASN (ProASN) 2026: 2.655 soal unik (5 paket x 531 soal), timer per subtes, Flash Card 20 detik, pembahasan, dan rapor profil ala MyASN. Projek iseng dari Jstfire.';
  return {
    title,
    description,
    canonical: `${ORIGIN}/`,
    robots: robotsAllow,
    xRobotsTag: robotsAllow,
    ogType: 'website',
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Tryout BuselData - ProASN Arena',
        url: `${ORIGIN}/`,
        inLanguage: 'id-ID',
      },
      SOFTWARE_APP_LD,
    ],
    preHydrationHtml: `<main>
<h1>Latihan CAT Asesmen ASN, terukur dan gratis.</h1>
<p>${escapeHtmlText(description)}</p>
<p>Portal latihan independen (bukan situs resmi BKN) dengan Mode Guest gratis dan akun terdaftar tanpa verifikasi email.</p>
<a href="/AsesmenProASN">Masuk Asesmen ProASN</a>
</main>`,
  };
}

export function buildMetaHeadHtml(meta: RouteSeoMeta): string {
  const esc = escapeHtmlText;
  const ldScripts = meta.jsonLd
    .map((obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`)
    .join('\n    ');
  return `<title>${esc(meta.title)}</title>
    <meta name="description" content="${esc(meta.description)}" />
    <meta name="robots" content="${esc(meta.robots)}" />
    <meta name="googlebot" content="${esc(meta.robots)}" />
    <link rel="canonical" href="${esc(meta.canonical)}" />
    <meta property="og:locale" content="id_ID" />
    <meta property="og:site_name" content="ProASN Arena - Tryout BuselData" />
    <meta property="og:type" content="${esc(meta.ogType)}" />
    <meta property="og:title" content="${esc(meta.title)}" />
    <meta property="og:description" content="${esc(meta.description)}" />
    <meta property="og:url" content="${esc(meta.canonical)}" />
    <meta property="og:image" content="${OG_IMAGE}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="Tryout Asesmen ProASN 2026 - 5 Paket 531 Soal dan Rapor ala MyASN" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${esc(meta.title)}" />
    <meta name="twitter:description" content="${esc(meta.description)}" />
    <meta name="twitter:image" content="${OG_IMAGE}" />
    ${ldScripts}`;
}
