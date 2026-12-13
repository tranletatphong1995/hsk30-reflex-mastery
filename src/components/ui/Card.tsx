import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PAD_CLASSES = {
  none: '',
  sm: 'p-3',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-7',
};

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  padding = 'md',
}) => {
  return (
    <div
      className={`bg-[var(--bg-surface)] border border-[var(--border-ink)] rounded-2xl shadow-[0_2px_12px_rgba(28,25,23,0.04)] ${PAD_CLASSES[padding]} ${className}`}
    >
      {children}
    </div>
  );
};
