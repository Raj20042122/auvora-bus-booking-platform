import { Link } from 'react-router-dom';

export function Brand({ onClick, compact = false, dark = false, large = false }: { onClick?: () => void; compact?: boolean; dark?: boolean; large?: boolean }) {
  return <Link to="/" onClick={onClick} aria-label="AUVORA home" className={`brand-lockup ${large ? 'brand-lockup-large' : ''} ${dark ? 'brand-on-dark' : 'brand-on-light'}`}>
    <img className="brand-mark" src="/images/auvora-mark.svg" alt="" aria-hidden="true" />
    <span className="brand-copy">
      <span className="brand-wordmark">AUVORA</span>
      {!compact && <span className="brand-tagline"><i aria-hidden="true" />YOUR JOURNEY, YOUR WAY.<i aria-hidden="true" /></span>}
    </span>
  </Link>;
}
