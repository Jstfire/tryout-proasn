import React, { useEffect, useRef, useState } from 'react';
import { BGM_TRACKS, soundEngine, type BgmTrackId } from '../lib/sound';
import { EqualizerBarsIcon, MusicNoteIcon, VolumeIcon } from './Icons';

export const AudioControlPopover: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [bgmOn, setBgmOn] = useState<boolean>(() => soundEngine.isBgmEnabled());
  const [track, setTrack] = useState<BgmTrackId>(() => soundEngine.getBgmTrack());
  const [sfxMuted, setSfxMuted] = useState<boolean>(() => soundEngine.isMuted());
  const [vol, setVol] = useState<number>(() => Math.round(soundEngine.getVolume() * 100));
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleToggleBgm = () => {
    const next = soundEngine.toggleBgm();
    setBgmOn(next);
    soundEngine.playClick();
  };

  const handleSelectTrack = (id: BgmTrackId) => {
    soundEngine.setBgmTrack(id, true);
    setTrack(id);
    setBgmOn(true);
    soundEngine.playClick();
  };

  const handleToggleSfx = () => {
    const nextMuted = soundEngine.toggleMute();
    setSfxMuted(nextMuted);
    if (!nextMuted) soundEngine.playClick();
  };

  const handleVolumeChange = (nextPct: number) => {
    setVol(nextPct);
    soundEngine.setVolume(nextPct / 100);
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label="Pengaturan Backsound dan Efek Suara"
        onClick={() => setOpen((v) => !v)}
        className={`h-10 px-2.5 sm:px-3 rounded-[var(--radius-sm)] border flex items-center gap-1.5 text-xs font-semibold transition-colors duration-150 ${
          bgmOn
            ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
            : 'bg-[var(--surface-card)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]'
        }`}
      >
        {bgmOn ? (
          <EqualizerBarsIcon active className="w-4 h-4 shrink-0" />
        ) : (
          <VolumeIcon muted={sfxMuted} className="w-4 h-4 shrink-0" />
        )}
        <span className="hidden md:inline">{bgmOn ? 'Musik ON' : 'Audio'}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Pengaturan Audio Arena"
          className="fixed left-3 right-3 top-[64px] w-auto max-h-[calc(100dvh-84px)] overflow-y-auto sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:max-h-[80dvh] rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-[var(--shadow-modal)] p-4 space-y-3.5 z-50 modal-dialog"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
            <div className="flex items-center gap-2">
              <MusicNoteIcon className="w-4 h-4 text-[var(--accent-text)]" />
              <span className="font-display font-bold text-sm text-[var(--text-primary)]">
                Backsound &amp; Efek Suara
              </span>
            </div>
            <span className="text-[11px] font-mono-num text-[var(--text-muted)]">
              {bgmOn ? 'Musik Hidup' : 'Default Mati'}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--text-primary)]">Backsound Musik Arena</div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Otomatis lebih cepat saat detik terakhir
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={bgmOn}
              onClick={handleToggleBgm}
              className={`min-w-[68px] h-8 px-2.5 rounded-full border text-xs font-bold transition-colors duration-150 ${
                bgmOn
                  ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-[var(--text-on-accent)]'
                  : 'bg-[var(--surface-subtle)] border-[var(--border-strong)] text-[var(--text-secondary)]'
              }`}
            >
              {bgmOn ? 'Hidup' : 'Mati'}
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
              Pilih Gaya Backsound
            </div>
            <div className="space-y-1.5">
              {BGM_TRACKS.map((t) => {
                const selected = track === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTrack(t.id)}
                    className={`w-full text-left px-3 py-2 rounded-[var(--radius-sm)] border transition-colors duration-150 ${
                      selected
                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                        : 'bg-[var(--surface-page)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold ${
                          selected ? 'text-[var(--accent-text)]' : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {t.title}
                      </span>
                      <span className="text-[10px] font-mono-num text-[var(--text-muted)]">{t.bpm} BPM</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-secondary)] leading-snug mt-0.5">{t.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)]">SFX Jawaban &amp; Peringatan Waktu</div>
                <div className="text-[11px] text-[var(--text-muted)]">Detak detik akhir, combo, dan alarm subtes</div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={!sfxMuted}
                onClick={handleToggleSfx}
                className={`min-w-[68px] h-8 px-2.5 rounded-full border text-xs font-bold transition-colors duration-150 ${
                  !sfxMuted
                    ? 'bg-[var(--surface-ink)] border-[var(--surface-ink)] text-[var(--text-on-ink)]'
                    : 'bg-[var(--surface-subtle)] border-[var(--border-strong)] text-[var(--text-secondary)]'
                }`}
              >
                {!sfxMuted ? 'Hidup' : 'Bisu'}
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <label htmlFor="audio-vol-slider" className="text-[11px] font-semibold text-[var(--text-muted)] shrink-0">
                Volume
              </label>
              <input
                id="audio-vol-slider"
                type="range"
                min={10}
                max={100}
                step={5}
                value={vol}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="flex-1 h-2 accent-[var(--accent-primary)] cursor-pointer"
              />
              <span className="shrink-0 w-11 text-right text-[11px] font-mono-num font-bold text-[var(--text-primary)]">
                {vol}%
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setSfxMuted(false);
                soundEngine.previewCriticalCountdown();
              }}
              className="w-full py-1.5 px-3 rounded-[var(--radius-sm)] border border-[var(--status-danger-border)] bg-[var(--status-danger-soft)] text-[var(--status-danger-text)] text-xs font-bold hover:opacity-90 transition-opacity duration-150"
            >
              Tes SFX Detik Kritis (Menegangkan)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
