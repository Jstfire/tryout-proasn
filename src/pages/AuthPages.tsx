import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { GoogleGIcon } from '../components/Icons';
import { BrandMark } from '../components/BrandMark';
import type { UserProfile } from '../lib/types';

export const LoginPage: React.FC = () => {
  const { setUserDirect, googleOAuthConfigured } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const rawErrParam = params.get('error');
  const rawNext = params.get('next') || '';
  const safeNext = rawNext.startsWith('/AsesmenProASN') && !rawNext.startsWith('//') ? rawNext : '/AsesmenProASN';
  const nextSuffix = rawNext.startsWith('/AsesmenProASN') && !rawNext.startsWith('//') ? `?next=${encodeURIComponent(rawNext)}` : '';
  const [error, setError] = useState(
    rawErrParam === 'account_disabled'
      ? 'Akun Anda sedang dinonaktifkan oleh Superadmin.'
      : rawErrParam
      ? `Login Google gagal (${rawErrParam}).`
      : ''
  );

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserProfile; sessionToken?: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier, password }),
      });
      setUserDirect(res.user, res.sessionToken);
      nav(safeNext);
    } catch (err: any) {
      setError(err.message || 'Gagal masuk akun');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[420px] mx-auto px-4 py-8 sm:py-10">
      <div className="surface-panel p-6 sm:p-7 space-y-5">
        <div className="space-y-1.5">
          <BrandMark className="w-8 h-8" variant="color" />
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] pt-1">
            Masuk ke ProASN Arena
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Simpan rapor MyASN, profil RIASEC, Talent DNA, dan masuk Leaderboard.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-[var(--radius-sm)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-danger-text)]">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="login-identifier" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Username atau Email
            </label>
            <input
              id="login-identifier"
              type="text"
              required
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="nama_pengguna atau email@contoh.com"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5">
              Kata Sandi
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="field-input"
            />
          </div>
          <button type="submit" disabled={loading} className="btn btn-primary w-full">
            {loading ? 'Memverifikasi...' : 'Masuk'}
          </button>
        </form>

        {googleOAuthConfigured && (
          <>
            <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <div className="flex-1 h-px bg-[var(--border-subtle)]" />
              <span>atau</span>
              <div className="flex-1 h-px bg-[var(--border-subtle)]" />
            </div>
            <a href="/api/auth/google" className="btn btn-secondary w-full">
              <GoogleGIcon className="w-5 h-5" />
              Masuk dengan Google
            </a>
          </>
        )}

        <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2 text-center text-xs sm:text-sm">
          <p className="text-[var(--text-secondary)]">
            Belum punya akun?{' '}
            <Link to={`/AsesmenProASN/register${nextSuffix}`} className="font-semibold text-[var(--accent-text)] hover:underline">
              Daftar gratis tanpa verifikasi email
            </Link>
          </p>
          <Link to="/AsesmenProASN" className="inline-block text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] underline">
            Lanjutkan sebagai Guest tanpa akun
          </Link>
        </div>
      </div>
    </div>
  );
};

export const RegisterPage: React.FC = () => {
  const { setUserDirect, googleOAuthConfigured } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next') || '';
  const safeNext = rawNext.startsWith('/AsesmenProASN') && !rawNext.startsWith('//') ? rawNext : '/AsesmenProASN/profil';
  const nextSuffix = rawNext.startsWith('/AsesmenProASN') && !rawNext.startsWith('//') ? `?next=${encodeURIComponent(rawNext)}` : '';
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: UserProfile; sessionToken?: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, username, email, password }),
      });
      setUserDirect(res.user, res.sessionToken);
      nav(safeNext);
    } catch (err: any) {
      setError(err.message || 'Gagal mendaftar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-[420px] mx-auto px-4 py-8 sm:py-10">
      <div className="surface-panel p-6 sm:p-7 space-y-5">
        <div className="space-y-1.5">
          <BrandMark className="w-8 h-8" variant="color" />
          <h1 className="font-display text-2xl font-extrabold text-[var(--text-primary)] pt-1">
            Daftar Akun Baru
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Cukup nama, username, dan email. Akun langsung aktif tanpa verifikasi email.
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-[var(--radius-sm)] bg-[var(--status-danger-soft)] border border-[var(--status-danger-border)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-danger-text)]">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3">
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Nama Lengkap
            </label>
            <input
              id="reg-name"
              type="text"
              required
              minLength={2}
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama lengkap Anda"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="reg-username" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Username (huruf, angka, atau underscore)
            </label>
            <input
              id="reg-username"
              type="text"
              required
              pattern="[a-zA-Z0-9_]{3,24}"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="nama_anda"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Email
            </label>
            <input
              id="reg-email"
              type="email"
              required
              autoComplete="email"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="email@contoh.com"
              className="field-input"
            />
          </div>
          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
              Kata Sandi (minimal 6 karakter)
            </label>
            <input
              id="reg-password"
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="field-input"
            />
          </div>
          <button type="submit" disabled={loading} className="btn btn-primary w-full">
            {loading ? 'Mendaftarkan...' : 'Buat Akun & Mulai'}
          </button>
        </form>

        {googleOAuthConfigured && (
          <>
            <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
              <div className="flex-1 h-px bg-[var(--border-subtle)]" />
              <span>atau</span>
              <div className="flex-1 h-px bg-[var(--border-subtle)]" />
            </div>
            <a href="/api/auth/google" className="btn btn-secondary w-full">
              <GoogleGIcon className="w-5 h-5" />
              Daftar Cepat via Google
            </a>
          </>
        )}

        <p className="text-center text-xs sm:text-sm text-[var(--text-secondary)]">
          Sudah punya akun?{' '}
          <Link to={`/AsesmenProASN/login${nextSuffix}`} className="font-semibold text-[var(--accent-text)] hover:underline">
            Masuk di sini
          </Link>
        </p>
      </div>
    </div>
  );
};
