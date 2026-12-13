import React from 'react';
import { BRAND } from '../../config/appConfig';

interface BrandBadgeProps {
  compact?: boolean;
  className?: string;
}

export const BrandBadge: React.FC<BrandBadgeProps> = ({
  compact = false,
  className = '',
}) => {
  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[#C83E2B]/10 border border-[#C83E2B]/25 text-[11px] font-semibold text-[#C83E2B] dark:text-[#F87171] ${className}`}
      >
        <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-[var(--cinnabar)] text-white font-hanzi-serif text-[10px] font-bold">
          {BRAND.sealText}
        </span>
        <span className="truncate">{BRAND.author}</span>
      </div>
    );
  }

  return (
    <div
      className={`p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-ink)] ${className}`}
    >
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-[var(--cinnabar)] text-white flex items-center justify-center font-hanzi-serif text-sm font-bold shadow-sm shrink-0">
          {BRAND.sealText}
        </div>
        <div className="min-w-0">
          <div className="text-[10px] uppercase tracking-wider font-semibold text-[var(--text-muted)]">
            Xây dựng & Thiết kế bởi
          </div>
          <div className="text-xs font-bold text-[var(--text-ink)] leading-snug">
            {BRAND.author}
          </div>
        </div>
      </div>
    </div>
  );
};
