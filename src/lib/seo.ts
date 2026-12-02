import { useEffect } from 'react';

interface ClientMetaEntry {
  title: string;
  description: string;
  canonical: string;
  robots: string;
}

const ORIGIN = 'https://tryout.buseldata.com';

function resolveClientMeta(pathname: string): ClientMetaEntry {
  const clean = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const allow = 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';

  if (
    clean === '/AsesmenProASN/login' ||
    clean === '/AsesmenProASN/register' ||
    clean === '/AsesmenProASN/profil' ||
    clean.startsWith('/AsesmenProASN/exam/') ||
    clean.startsWith('/AsesmenProASN/hasil/')
  ) {
    return {
      title: 'Sesi & Akun | ProASN Arena',
      description: 'Halaman sesi latihan atau akun peserta Tryout Asesmen ProASN 2026.',
      canonical: `${ORIGIN}${clean}`,
      robots: 'noindex, nofollow',
    };
  }
  if (clean.startsWith('/AsesmenProASN/profil/')) {
    return {
      title: 'Profil Publik RIASEC Peserta | ProASN Arena',
      description: 'Pemetaan minat Tripatha Karier RIASEC peserta Tryout Asesmen ProASN 2026.',
      canonical: `${ORIGIN}${clean}`,
      robots: 'noindex, follow',
    };
  }
  const pm = clean.match(/^\/AsesmenProASN\/simulasi\/(set_[1-5])\/pembahasan$/);
  if (pm) {
    const pkg = ({ set_1: 'A', set_2: 'B', set_3: 'C', set_4: 'D', set_5: 'E' } as Record<string, string>)[pm[1]] || pm[1];
    return {
      title: `Pembahasan Soal ProASN 2026 Paket ${pkg} | ProASN Arena`,
      description: `Pembahasan lengkap 531 soal Tryout ProASN 2026 Paket ${pkg} per subtes lengkap dengan kunci dan bobot SJT.`,
      canonical: `${ORIGIN}${clean}`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN/simulasi') {
    return {
      title: '5 Paket Simulasi Penuh ProASN 2026 (531 Soal / 15 Subtes) | ProASN Arena',
      description: 'Pilih 5 paket simulasi CAT Profiling ASN 2026 (2.655 soal unik) atau pelajari pembahasan langsung.',
      canonical: `${ORIGIN}/AsesmenProASN/simulasi`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN/subtes') {
    return {
      title: 'Drill 15 Subtes ProASN, Tripatha RIASEC & Talent DNA | ProASN Arena',
      description: 'Latih fokus 15 subtes ProASN serta isi instrumen Tripatha RIASEC dan 45 Talent DNA.',
      canonical: `${ORIGIN}/AsesmenProASN/subtes`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN/leaderboard') {
    return {
      title: 'Papan Peringkat Nasional Tryout ProASN 2026 | ProASN Arena',
      description: 'Peringkat akumulasi, simulasi penuh, dan Flash Card peserta Tryout ProASN 2026.',
      canonical: `${ORIGIN}/AsesmenProASN/leaderboard`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN') {
    return {
      title: 'Tryout Asesmen ProASN 2026 Gratis (531 Soal CAT & Rapor ala MyASN)',
      description: 'Latihan Tryout Asesmen Profiling ASN (ProASN) 2026 gratis: 5 paket simulasi 531 soal dalam 15 subtes (2.655 soal unik), Flash Card 20 detik anti-ulang, Mansoskul, Literasi Digital, RIASEC, Talent DNA & rapor ala MyASN.',
      canonical: `${ORIGIN}/AsesmenProASN`,
      robots: allow,
    };
  }
  return {
    title: 'Tryout BuselData | Portal Tryout CAT Asesmen ProASN 2026 Gratis',
    description: 'Portal tryout CAT independen gratis untuk Asesmen Profiling ASN (ProASN) 2026: 2.655 soal unik (5 paket x 531 soal), timer per subtes, Flash Card 20 detik, dan rapor profil ala MyASN.',
    canonical: `${ORIGIN}/`,
    robots: allow,
  };
}

function setMetaAttr(selector: string, attr: string, value: string) {
  const el = document.querySelector(selector);
  if (el) el.setAttribute(attr, value);
}

export function usePageSeo(pathname: string) {
  useEffect(() => {
    const meta = resolveClientMeta(pathname);
    document.title = meta.title;
    setMetaAttr('meta[name="description"]', 'content', meta.description);
    setMetaAttr('meta[name="robots"]', 'content', meta.robots);
    setMetaAttr('link[rel="canonical"]', 'href', meta.canonical);
    setMetaAttr('meta[property="og:title"]', 'content', meta.title);
    setMetaAttr('meta[property="og:description"]', 'content', meta.description);
    setMetaAttr('meta[property="og:url"]', 'content', meta.canonical);
    setMetaAttr('meta[name="twitter:title"]', 'content', meta.title);
    setMetaAttr('meta[name="twitter:description"]', 'content', meta.description);
  }, [pathname]);
}
