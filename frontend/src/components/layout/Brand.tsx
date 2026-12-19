import { BusFront } from 'lucide-react';
import { Link } from 'react-router-dom';

export function Brand({ onClick, compact = false, dark = false, large = false }: { onClick?: () => void; compact?: boolean; dark?: boolean; large?: boolean }) {
  return <Link to="/" onClick={onClick} aria-label="AUVORA home" className={`inline-flex shrink-0 items-center ${large ? 'gap-2 sm:gap-3 lg:gap-4' : 'gap-2.5'}`}>
    <span aria-hidden="true" className={`grid shrink-0 place-items-center ${large ? 'size-14 text-peach sm:size-16 lg:size-[4.25rem]' : 'size-10 rounded-xl'} ${!large && (dark ? 'bg-terracotta text-white' : 'bg-navy text-cream')}`}>{large ? <span className="font-serif text-6xl font-black italic leading-none tracking-[-.12em] sm:text-7xl lg:text-[4.4rem]">A</span> : <BusFront size={22} strokeWidth={1.9} />}</span>
    <span className="leading-none">
      <span className={`block font-display font-extrabold tracking-[.09em] ${large ? 'text-[28px] sm:text-[32px] lg:text-[28px]' : 'text-[18px]'} ${dark ? 'text-cream' : 'text-navy'}`}>AUVORA</span>
      {!compact && <span className={`mt-1 block font-semibold tracking-[.055em] ${large ? 'text-[9px] sm:text-[11px] lg:text-[10px]' : 'text-[9px]'} ${dark ? 'text-white/75' : 'text-muted'}`}>YOUR JOURNEY, YOUR WAY.</span>}
    </span>
  </Link>;
}
