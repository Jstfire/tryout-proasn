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

  if (clean === '/AsesmenProASN/admin') {
    return {
      title: 'Panel Superadmin | ProASN Arena',
      description: 'Panel kendali Superadmin Tryout Asesmen ProASN 2026.',
      canonical: `${ORIGIN}${clean}`,
      robots: 'noindex, nofollow',
    };
  }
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
      description: `Pembahasan lengkap 621 butir soal Tryout ProASN 2026 Paket ${pkg} dalam 16 subtes lengkap dengan kunci dan bobot SJT.`,
      canonical: `${ORIGIN}${clean}`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN/simulasi') {
    return {
      title: '5 Paket Simulasi Penuh ProASN 2026 (621 Butir / 16 Subtes) | ProASN Arena',
      description: 'Pilih 5 paket simulasi CAT Profiling ASN 2026 (3.105 soal unik dalam 16 subtes resmi BKN 152 menit) atau pelajari pembahasan langsung.',
      canonical: `${ORIGIN}/AsesmenProASN/simulasi`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN/subtes') {
    return {
      title: 'Drill 16 Subtes ProASN, Tripatha RIASEC & Talent DNA | ProASN Arena',
      description: 'Latih fokus 16 subtes ProASN serta isi instrumen Tripatha RIASEC 48-48-60-12 dan slider 90 Talent DNA.',
      canonical: `${ORIGIN}/AsesmenProASN/subtes`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN/leaderboard') {
    return {
      title: 'Papan Peringkat Nasional Tryout ProASN 2026 | ProASN Arena',
      description: 'Peringkat Akumulasi Total, Simulasi Penuh, Flash Card, Blitz Sprint, Drill Subtes, dan Review Soal Salah peserta Tryout ProASN 2026.',
      canonical: `${ORIGIN}/AsesmenProASN/leaderboard`,
      robots: allow,
    };
  }
  if (clean === '/AsesmenProASN') {
    return {
      title: 'Tryout Asesmen ProASN 2026 Gratis (16 Subtes BKN & Rapor ala MyASN)',
      description: 'Latihan Tryout Asesmen Profiling ASN (ProASN) 2026 gratis: 5 paket simulasi 621 butir (531 CAT BKN + 90 slider Talent DNA) dalam 16 subtes resmi BKN 152 menit (3.105 soal unik), Flash Card 20 detik anti-ulang, Mansoskul, Literasi Digital, RIASEC & rapor ala MyASN.',
      canonical: `${ORIGIN}/AsesmenProASN`,
      robots: allow,
    };
  }
  return {
    title: 'Tryout BuselData | Portal Tryout CAT Asesmen ProASN 2026 Gratis',
    description: 'Portal tryout CAT independen gratis untuk Asesmen Profiling ASN (ProASN) 2026: 3.105 soal unik (5 paket x 621 butir dalam 16 subtes resmi BKN 152 menit), Flash Card 20 detik, dan rapor profil ala MyASN.',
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
