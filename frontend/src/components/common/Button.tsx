import type { ButtonHTMLAttributes } from 'react';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
  size?: 'normal' | 'small';
};

const variants = {
  primary: 'bg-blue text-white shadow-sm hover:bg-blue-700 hover:shadow-md disabled:bg-blue-300',
  secondary: 'border border-line bg-white text-navy hover:border-blue/40 hover:bg-sky/50',
  quiet: 'text-muted hover:bg-sky hover:text-navy',
  danger: 'bg-danger text-white hover:bg-red-700',
};

export function Button({ variant = 'primary', size = 'normal', className = '', ...props }: ButtonProps) {
  return <button className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue/20 disabled:cursor-not-allowed disabled:opacity-60 ${size === 'small' ? 'min-h-9 px-3 text-xs' : 'min-h-11 px-5 text-sm'} ${variants[variant]} ${className}`} {...props} />;
}
