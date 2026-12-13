import React from 'react';

type BadgeTone = 'neutral' | 'cinnabar' | 'jade' | 'amber' | 'blue' | 'red';

interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}

const TONE_MAP: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-ink)]',
  cinnabar: 'bg-[#C83E2B]/12 text-[#C83E2B] dark:text-[#F87171] border-[#C83E2B]/25',
  jade: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/25',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25',
  blue: 'bg-blue-500/12 text-blue-700 dark:text-blue-400 border-blue-500/25',
  red: 'bg-red-500/12 text-red-700 dark:text-red-400 border-red-500/25',
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  tone = 'neutral',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${TONE_MAP[tone]} ${className}`}
    >
      {children}
    </span>
  );
};
