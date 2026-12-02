import React from 'react';

export interface PresetAvatarItem {
  id: string;
  label: string;
  bg: string;
  shirt: string;
  skin: string;
  hair: string;
  badgeColor: string;
  glasses?: boolean;
}

export const PRESET_AVATARS: PresetAvatarItem[] = [
  { id: 'asn-01', label: 'Analis Muda', bg: '#E0F2FE', shirt: '#0F2942', skin: '#F2C6A0', hair: '#1E293B', badgeColor: '#0D9488', glasses: true },
  { id: 'asn-02', label: 'Statistisi', bg: '#CCFBF1', shirt: '#0D9488', skin: '#E5B28A', hair: '#27272A', badgeColor: '#F59E0B' },
  { id: 'asn-03', label: 'Perencana', bg: '#FEF3C7', shirt: '#1D4ED8', skin: '#F6D2B5', hair: '#3F2E26', badgeColor: '#F59E0B', glasses: true },
  { id: 'asn-04', label: 'Pranata Komputer', bg: '#DBEAFE', shirt: '#0F172A', skin: '#D9A077', hair: '#0F172A', badgeColor: '#38BDF8', glasses: true },
  { id: 'asn-05', label: 'Auditor', bg: '#FCE7F3', shirt: '#BE123C', skin: '#F4CEAE', hair: '#1F2937', badgeColor: '#FBBF24' },
  { id: 'asn-06', label: 'Pustakawan', bg: '#DCFCE7', shirt: '#047857', skin: '#E6B58F', hair: '#292524', badgeColor: '#10B981', glasses: true },
  { id: 'asn-07', label: 'Arsiparis', bg: '#FFEDD5', shirt: '#C2410C', skin: '#F1C29B', hair: '#18181B', badgeColor: '#FB923C' },
  { id: 'asn-08', label: 'Widyaswara', bg: '#E2E8F0', shirt: '#334155', skin: '#D49B72', hair: '#1E293B', badgeColor: '#0EA5E9', glasses: true },
  { id: 'asn-09', label: 'Pelayan Publik', bg: '#ECFDF5', shirt: '#065F46', skin: '#F5CFB0', hair: '#3B2F2F', badgeColor: '#34D399' },
  { id: 'asn-10', label: 'Koordinator', bg: '#FEF9C3', shirt: '#0F2942', skin: '#DDA67D', hair: '#0F172A', badgeColor: '#F59E0B' },
  { id: 'asn-11', label: 'Inovator SPBE', bg: '#E0E7FF', shirt: '#1E40AF', skin: '#F3C7A3', hair: '#1E293B', badgeColor: '#2DD4BF', glasses: true },
  { id: 'asn-12', label: 'Mediator', bg: '#FFE4E6', shirt: '#9F1239', skin: '#E8B894', hair: '#27272A', badgeColor: '#FDA4AF' },
  { id: 'asn-13', label: 'Analis SDM', bg: '#F1F5F9', shirt: '#0D9488', skin: '#F6D3B8', hair: '#334155', badgeColor: '#F59E0B', glasses: true },
  { id: 'asn-14', label: 'Supervisor', bg: '#D1FAE5', shirt: '#0F2942', skin: '#CE926B', hair: '#18181B', badgeColor: '#14B8A6' },
  { id: 'asn-15', label: 'Kandidat Star', bg: '#FEF3C7', shirt: '#B45309', skin: '#F1C19C', hair: '#1F2937', badgeColor: '#FDE047' },
  { id: 'asn-16', label: 'Guest Explorer', bg: '#E2E8F0', shirt: '#475569', skin: '#E6B792', hair: '#334155', badgeColor: '#94A3B8' },
];

export const PresetAvatarSvg: React.FC<{ id: string; className?: string }> = ({ id, className = 'w-12 h-12' }) => {
  const item = PRESET_AVATARS.find((a) => a.id === id) || PRESET_AVATARS[0];
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <rect width="64" height="64" rx="32" fill={item.bg} />
      <path d="M12 60c2-11 10-16 20-16s18 5 20 16" fill={item.shirt} />
      <path d="M26 44l6 8 6-8" fill="#FFFFFF" opacity="0.9" />
      <circle cx="32" cy="27" r="11" fill={item.skin} />
      <path d="M20 26c0-8 5-14 12-14s12 6 12 14c-2-5-6-7-12-7s-10 2-12 7z" fill={item.hair} />
      <circle cx="28" cy="28" r="1.5" fill="#0F172A" />
      <circle cx="36" cy="28" r="1.5" fill="#0F172A" />
      <path d="M29 33c1.8 1.6 4.2 1.6 6 0" stroke="#7C2D12" strokeWidth="1.6" strokeLinecap="round" />
      {item.glasses && (
        <g stroke="#0F2942" strokeWidth="1.4">
          <rect x="24" y="25" width="7" height="5" rx="1.5" fill="none" />
          <rect x="33" y="25" width="7" height="5" rx="1.5" fill="none" />
          <line x1="31" y1="27.5" x2="33" y2="27.5" />
        </g>
      )}
      <circle cx="48" cy="50" r="6" fill={item.badgeColor} stroke="#FFFFFF" strokeWidth="2" />
    </svg>
  );
};

export const UserAvatar: React.FC<{
  avatarType?: string;
  avatarValue?: string;
  name?: string;
  sizeClass?: string;
}> = ({ avatarType = 'preset', avatarValue = 'asn-01', name = 'ASN', sizeClass = 'w-10 h-10' }) => {
  if ((avatarType === 'drive' || avatarType === 'google') && avatarValue && (avatarValue.startsWith('/api/') || avatarValue.startsWith('http'))) {
    return (
      <img
        src={avatarValue}
        alt={`Avatar ${name}`}
        className={`${sizeClass} rounded-full object-cover border border-[var(--border-subtle)] bg-[var(--surface-subtle)] shrink-0`}
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <div className={`${sizeClass} rounded-full overflow-hidden border border-[var(--border-subtle)] shrink-0`}>
      <PresetAvatarSvg id={avatarValue || 'asn-01'} className="w-full h-full" />
    </div>
  );
};
