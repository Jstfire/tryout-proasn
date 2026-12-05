import React from 'react';
import { useTheme } from '../context/ThemeContext';
import { MoonIcon, SunIcon } from './Icons';

interface ThemeToggleProps {
  showLabel?: boolean;
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ showLabel = false, className = '' }) => {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const label = isDark ? 'Mode Terang' : 'Mode Gelap';

  const hasHiddenUtility = /\bhidden\b/.test(className);
  const displayCls = hasHiddenUtility ? '' : 'inline-flex';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className={`h-10 ${
        showLabel ? 'px-3 w-full justify-start' : 'w-10 justify-center'
      } ${displayCls} items-center gap-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] active:scale-[0.975] transition-[transform,background-color,color,border-color] duration-150 ease-[var(--ease-out)] text-xs font-semibold ${className}`}
    >
      {isDark ? (
        <SunIcon key="sun" className="w-4 h-4 shrink-0 theme-icon-spin text-[var(--game-gold)]" />
      ) : (
        <MoonIcon key="moon" className="w-4 h-4 shrink-0 theme-icon-spin" />
      )}
      {showLabel && <span className="truncate">{label}</span>}
    </button>
  );
};
