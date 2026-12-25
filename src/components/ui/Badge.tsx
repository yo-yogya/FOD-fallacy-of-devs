import { clsx } from 'clsx';

interface BadgeProps {
  children: React.ReactNode;
  variant?: 'blue' | 'red' | 'green' | 'yellow' | 'gray';
  className?: string;
}

export function Badge({ children, variant = 'blue', className }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold tracking-wide border transition-colors',
        {
          'bg-[#38bdf8]/15 text-[#7dd3fc] border-[#38bdf8]/35': variant === 'blue',
          'bg-[#eb0037]/15 text-[#fda4af] border-[#eb0037]/40': variant === 'red',
          'bg-[#a3ea2a]/15 text-[#bef264] border-[#a3ea2a]/40': variant === 'green',
          'bg-amber-400/15 text-amber-300 border-amber-400/35': variant === 'yellow',
          'bg-slate-500/15 text-slate-300 border-slate-500/35': variant === 'gray',
        },
        className
      )}
      style={{
        boxShadow: 'none',
        textShadow: 'none',
      }}
    >
      {children}
    </span>
  );
}
