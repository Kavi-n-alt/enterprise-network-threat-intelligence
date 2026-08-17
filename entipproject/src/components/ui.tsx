import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{title}</h1>
        {subtitle && <p className="text-sm text-slate-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

const severityStyles: Record<string, string> = {
  low: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  medium: 'bg-warning-100 text-warning-700 dark:bg-warning-950 dark:text-warning-300',
  high: 'bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300',
  critical: 'bg-error-600 text-white',
};

export function SeverityBadge({ severity }: { severity: string }) {
  return <span className={`badge ${severityStyles[severity] ?? severityStyles.low}`}>{severity}</span>;
}

const statusStyles: Record<string, string> = {
  new: 'bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300',
  open: 'bg-primary-100 text-primary-700 dark:bg-primary-950 dark:text-primary-300',
  investigating: 'bg-warning-100 text-warning-700 dark:bg-warning-950 dark:text-warning-300',
  acknowledged: 'bg-accent-100 text-accent-700 dark:bg-accent-950 dark:text-accent-300',
  resolved: 'bg-success-100 text-success-700 dark:bg-success-950 dark:text-success-300',
  dismissed: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  false_positive: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400',
  active: 'bg-success-100 text-success-700 dark:bg-success-950 dark:text-success-300',
  suspended: 'bg-error-100 text-error-700 dark:bg-error-950 dark:text-error-300',
  invited: 'bg-warning-100 text-warning-700 dark:bg-warning-950 dark:text-warning-300',
  registered: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  staging: 'bg-accent-100 text-accent-700 dark:bg-accent-950 dark:text-accent-300',
  production: 'bg-success-100 text-success-700 dark:bg-success-950 dark:text-success-300',
  archived: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-500',
};

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${statusStyles[status] ?? 'bg-slate-100 text-slate-700'}`}>{status.replace('_', ' ')}</span>;
}

export function EmptyState({ icon: Icon, title, message }: { icon: React.ElementType; title: string; message: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-center">
      <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center mb-4">
        <Icon className="w-6 h-6 text-slate-400" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="text-sm text-slate-500 mt-1 max-w-sm">{message}</p>
    </div>
  );
}

export function Spinner({ className = '' }: { className?: string }) {
  return (
    <div className={`inline-block animate-spin rounded-full border-2 border-slate-300 border-t-primary-600 dark:border-slate-700 dark:border-t-primary-400 ${className}`} style={{ width: '1em', height: '1em' }} />
  );
}
