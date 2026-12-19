import { BusFront } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Brand({ onClick, compact = false, dark = false }: { onClick?: () => void; compact?: boolean; dark?: boolean }) {
  return <Link to="/" onClick={onClick} aria-label="AUVORA home" className="inline-flex shrink-0 items-center gap-2.5">
    <span className={`grid size-10 place-items-center rounded-xl ${dark ? 'bg-[#C66A4A] text-white' : 'bg-[#0F4A4A] text-[#FFF9F0]'}`}><BusFront size={22} strokeWidth={1.9} /></span>
    <span className="leading-none">
      <span className={`block font-display text-[18px] font-extrabold tracking-[.09em] ${dark ? 'text-[#FFF9F0]' : 'text-[#082F2F]'}`}>AUVORA</span>
      {!compact && <span className={`mt-1 block text-[9px] font-semibold tracking-[.055em] ${dark ? 'text-white/65' : 'text-muted'}`}>YOUR JOURNEY, YOUR WAY.</span>}
    </span>
  </Link>;
}
