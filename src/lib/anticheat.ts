import { useEffect, useRef } from 'react';
import { apiFetch } from './api';
import type { IntegrityEventItem } from './types';

export interface IntegrityHookOptions {
  attemptId: string;
  attemptNonce: string;
  enabled: boolean;
  allowAppSwitch?: boolean;
  contextLabel?: string;
  onViolation: (count: number, status: string, message: string, events?: IntegrityEventItem[]) => void;
}

export function useExamIntegrity({
  attemptId,
  attemptNonce,
  enabled,
  allowAppSwitch = false,
  contextLabel,
  onViolation,
}: IntegrityHookOptions) {
  const lastReportRef = useRef<number>(0);

  useEffect(() => {
    if (!enabled || !attemptId || !attemptNonce) return;

    const sendEvent = async (
      eventType: 'tab_switch' | 'window_blur' | 'copy_attempt' | 'devtools_shortcut',
      msg: string,
      extraDetail?: string
    ) => {
      const now = Date.now();
      if (now - lastReportRef.current < 1500) return;
      lastReportRef.current = now;
      const rawDetail = contextLabel
        ? extraDetail
          ? `${extraDetail} - ${contextLabel}`
          : `Subtes aktif: ${contextLabel}`
        : extraDetail;
      const detail = rawDetail ? rawDetail.slice(0, 180) : undefined;
      try {
        const res = await apiFetch<{
          violationCount: number;
          integrityStatus: string;
          ignored?: boolean;
          integrityEvents?: IntegrityEventItem[];
        }>(`/api/attempts/${attemptId}/integrity-event`, {
          method: 'POST',
          attemptNonce,
          body: JSON.stringify({ eventType, ...(detail ? { detail } : {}) }),
        });
        if (!res.ignored) {
          onViolation(res.violationCount, res.integrityStatus, msg, res.integrityEvents);
        }
      } catch {
        // ignore network hiccup on telemetry
      }
    };

    const onVisibility = () => {
      if (document.hidden) {
        sendEvent('tab_switch', 'Terdeteksi berpindah tab/aplikasi selama ujian berlangsung.');
      }
    };

    const onBlur = () => {
      if (!document.hidden) {
        sendEvent('window_blur', 'Jendela ujian kehilangan fokus.');
      }
    };

    const onCopyOrCut = (e: ClipboardEvent) => {
      e.preventDefault();
      sendEvent('copy_attempt', 'Penyalinan teks soal dinonaktifkan demi integritas tryout.', 'Perintah Copy/Cut');
    };

    const onContext = (e: MouseEvent) => {
      e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const ctrlOrMeta = e.ctrlKey || e.metaKey;
      const isDevShortcut =
        e.key === 'F12' ||
        (ctrlOrMeta && e.shiftKey && ['I', 'i', 'J', 'j', 'C', 'c'].includes(e.key)) ||
        (ctrlOrMeta && ['U', 'u', 'C', 'c', 'X', 'x'].includes(e.key));
      if (isDevShortcut) {
        e.preventDefault();
        const combo = `${ctrlOrMeta ? 'Ctrl+' : ''}${e.shiftKey ? 'Shift+' : ''}${e.key.toUpperCase()}`;
        sendEvent(
          'devtools_shortcut',
          'Pintasan inspeksi/salin diblokir selama sesi aktif.',
          `Pintasan: ${combo}`
        );
      }
    };

    if (!allowAppSwitch) {
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('blur', onBlur);
    }
    document.addEventListener('copy', onCopyOrCut);
    document.addEventListener('cut', onCopyOrCut);
    document.addEventListener('contextmenu', onContext);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('copy', onCopyOrCut);
      document.removeEventListener('cut', onCopyOrCut);
      document.removeEventListener('contextmenu', onContext);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [attemptId, attemptNonce, enabled, allowAppSwitch, contextLabel, onViolation]);
}
