import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';

type AlertProps = {
  children: ReactNode;
  tone?: 'error' | 'success' | 'info';
  className?: string;
};

const toneStyles = {
  error: 'border-danger/20 bg-danger/10 text-danger',
  success: 'border-success/20 bg-success/10 text-success',
  info: 'border-slate-blue/20 bg-slate-blue/5 text-navy',
};
const icons = { error: AlertCircle, success: CheckCircle2, info: Info };

export function Alert({ children, tone = 'info', className = '' }: AlertProps) {
  const Icon = icons[tone];
  return <div role={tone === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${toneStyles[tone]} ${className}`}>
    <Icon aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
    <div>{children}</div>
  </div>;
}
