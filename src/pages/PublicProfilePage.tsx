import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { UserAvatar } from '../components/PresetAvatars';
import { RiasecHexagonChart } from '../components/MyAsnCharts';
import { LockIcon } from '../components/Icons';

export const PublicProfilePage: React.FC = () => {
  const { user } = useAuth();
  const { username = '' } = useParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/profiles/${encodeURIComponent(username)}`)
      .then((res) => setData(res))
      .catch((e) => setError(e.message || 'Profil tidak ditemukan'))
      .finally(() => setLoading(false));
  }, [username]);

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center text-sm font-medium text-[var(--text-muted)]">
        Memuat profil publik...
      </div>
    );
  }

  if (error || !data?.profile) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="surface-panel p-7 text-center space-y-4">
          <h1 className="font-display text-lg font-bold text-[var(--text-primary)]">Profil Tidak Ditemukan</h1>
          <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          <Link to="/AsesmenProASN/leaderboard" className="btn btn-ink btn-sm">
            Kembali ke Leaderboard
          </Link>
        </div>
      </div>
    );
  }

  const p = data.profile;
  const tripatha = data.tripatha;
  const containerCls = user
    ? 'max-w-[1400px] mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5 page-stage-enter'
    : 'max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-5 page-stage-enter';

  return (
    <div className={containerCls}>
      <section className="surface-panel p-5 sm:p-6 space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <UserAvatar avatarType={p.avatarType} avatarValue={p.avatarValue} name={p.name} sizeClass="w-16 h-16 sm:w-20 sm:h-20" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--text-primary)] truncate">
                  {p.name}
                </h1>
                <span className="text-xs font-mono-num text-[var(--text-muted)]">@{p.username}</span>
              </div>
              <div className="text-xs sm:text-sm text-[var(--text-secondary)]">
                {p.jabatan} | {p.instansi}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs font-mono-num text-[var(--text-secondary)]">
                <span className="text-[var(--accent-text)] font-semibold">{p.rankTier}</span>
                <span>{p.xp} XP</span>
              </div>
            </div>
          </div>

          {data.isOwnProfile && (
            <Link to="/AsesmenProASN/profil" className="btn btn-primary btn-sm shrink-0">
              Buka Rapor Lengkap Saya
            </Link>
          )}
        </div>
        {p.bio && (
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] pt-3 border-t border-[var(--border-subtle)]">
            {p.bio}
          </p>
        )}
      </section>

      <div className="surface-subtle px-4 py-3 flex items-center gap-3 text-xs sm:text-sm text-[var(--text-secondary)]">
        <LockIcon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
        <span>
          Sesuai kebijakan privasi ProASN, profil peserta lain hanya menampilkan identitas diri dan pemetaan minat Tripatha Karier (RIASEC). Skor detail (Potensi, Mansoskul, JPM, dan 9-Box) disembunyikan.
        </span>
      </div>

      <section className="surface-panel p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Pemetaan Tripatha Karier (RIASEC)
          </h2>
          {tripatha && (
            <span className="px-2.5 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-border)] text-xs font-mono-num font-bold">
              Kode Minat: {tripatha.hollandCode}
            </span>
          )}
        </div>

        {tripatha ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
            <RiasecHexagonChart riasec={tripatha} />
            <div className="space-y-4">
              <div className="divide-y divide-[var(--border-subtle)]">
                {tripatha.topDimensions.map((d: any) => (
                  <div key={d.code} className="py-2.5 text-xs">
                    <div className="flex items-center justify-between font-bold text-[var(--text-primary)]">
                      <span>{d.code} - {d.name}</span>
                      <span className="font-mono-num text-[var(--accent-text)]">{d.pct}%</span>
                    </div>
                    <p className="text-[var(--text-secondary)] mt-0.5">{d.summary}</p>
                  </div>
                ))}
              </div>
              {tripatha.careerTracks?.length > 0 && (
                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1.5">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">Kecenderungan Jalur Karier</div>
                  {tripatha.careerTracks.map((tr: any) => (
                    <div key={tr.track} className="flex justify-between text-xs py-1">
                      <span className="text-[var(--text-secondary)]">{tr.label}</span>
                      <span className="font-mono-num font-bold text-[var(--text-primary)]">{tr.pct}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-muted)] text-center py-6">
            Peserta ini belum menyelesaikan pemetaan Tripatha Karier (RIASEC).
          </p>
        )}
      </section>
    </div>
  );
};
