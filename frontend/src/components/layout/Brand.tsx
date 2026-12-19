import { BusFront } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Brand({ onClick, compact = false }: { onClick?: () => void; compact?: boolean }) {
  return <Link to="/" onClick={onClick} aria-label="AUVORA home" className="inline-flex shrink-0 items-center gap-2.5">
    <span className="grid size-10 place-items-center rounded-lg bg-blue text-white"><BusFront size={23} strokeWidth={2.2} /></span>
    <span className="leading-none">
      <span className="block font-display text-[18px] font-extrabold tracking-[.09em] text-navy">AUVORA</span>
      {!compact && <span className="mt-1 block text-[9px] font-semibold tracking-[.035em] text-muted">Your Journey, Your Way.</span>}
    </span>
  </Link>;
}
