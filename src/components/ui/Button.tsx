import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'jade' | 'amber' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--cinnabar)] hover:bg-[var(--cinnabar-dark)] text-white shadow-sm active:scale-[0.98]',
  secondary:
    'bg-[var(--bg-subtle)] hover:bg-[#EAE1D0] dark:hover:bg-[#322C29] text-[var(--text-ink)] border border-[var(--border-ink)]',
  outline:
    'bg-transparent hover:bg-[var(--bg-subtle)] text-[var(--text-ink)] border border-[var(--border-ink)]',
  ghost: 'bg-transparent hover:bg-[var(--bg-subtle)] text-[var(--text-muted)]',
  jade: 'bg-[var(--jade)] hover:opacity-90 text-white shadow-sm active:scale-[0.98]',
  amber: 'bg-[var(--amber)] hover:opacity-90 text-white shadow-sm active:scale-[0.98]',
  danger: 'bg-red-600 hover:bg-red-700 text-white shadow-sm active:scale-[0.98]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-xl gap-2',
  lg: 'px-5 py-3 text-base rounded-2xl gap-2.5',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  disabled,
  children,
  ...rest
}) => {
  return (
    <button
      disabled={disabled}
      className={`inline-flex items-center justify-center font-semibold transition-all duration-150 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
