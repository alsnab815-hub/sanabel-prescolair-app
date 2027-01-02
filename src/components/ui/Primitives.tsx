import React from 'react';
import { X } from 'lucide-react';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`sanabel-card border border-sage-200/90 shadow-[0_2px_10px_-4px_rgba(92,18,36,0.08)] ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  title,
  subtitle,
  action,
  icon,
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sage-100 px-5 py-4">
      <div className="flex items-start gap-3">
        {icon && (
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
            {icon}
          </div>
        )}
        <div>
          <h3 className="text-base font-semibold text-emerald-deep">{title}</h3>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'gold' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  const variants: Record<ButtonVariant, string> = {
    primary:
      'sanabel-btn-primary hover:opacity-92 focus-visible:ring-emerald-brand/30 shadow-[0_4px_12px_-3px_rgba(122,28,50,0.4)]',
    secondary:
      'bg-emerald-soft text-emerald-deep border border-emerald-muted hover:bg-emerald-muted/80 focus-visible:ring-emerald-brand/25',
    gold: 'bg-gradient-to-l from-[#8F641B] via-[#B8862D] to-[#C89B3C] text-white hover:brightness-105 focus-visible:ring-gold-brand/30 shadow-[0_4px_12px_-3px_rgba(184,134,45,0.4)]',
    outline:
      'border border-sage-200 bg-white text-[#14161D] hover:bg-sage-50 hover:border-gold-brand/50',
    ghost: 'text-[#14161D]/80 hover:bg-sage-100 hover:text-emerald-deep',
    danger:
      'bg-[#9F1239] text-white hover:bg-[#881337] focus-visible:ring-[#9F1239]/30',
  };

  const sizes: Record<ButtonSize, string> = {
    sm: 'sanabel-btn h-8 px-3 text-xs gap-1.5',
    md: 'sanabel-btn h-10 px-4 text-sm gap-2',
    lg: 'sanabel-btn h-11 px-5 text-sm gap-2',
  };

  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function PageHeader({
  title,
  subtitle,
  badge,
  actions,
}: {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-bold text-emerald-deep sm:text-2xl">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-600">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-sage-200 bg-sage-50/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-emerald-brand shadow-xs ring-1 ring-sage-100">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-emerald-deep">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  size = 'md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg';
}) {
  if (!open) return null;
  const maxWidth = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
  }[size];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-emerald-deep/35 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-sage-200 bg-white shadow-xl ${maxWidth}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-sage-100 bg-ivory/70 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-emerald-deep">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-sage-100 hover:text-emerald-deep"
            aria-label="إغلاق"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
