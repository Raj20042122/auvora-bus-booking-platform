import { Armchair, ArrowRight, CalendarDays, ShieldCheck, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';

function RouteArt() {
  return (
    <svg viewBox="0 0 116 66" className="about-feature-art" aria-hidden="true">
      <path
        d="M22 22 C44 8, 62 12, 56 26 C50 38, 34 32, 34 42 C34 52, 60 50, 88 50"
        fill="none"
        stroke="#7A2E46"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeDasharray="1 0"
      />
      <circle cx="54" cy="24" r="3" fill="#FFF5ED" stroke="#98536A" strokeWidth="1.5" />
      <circle cx="34" cy="42" r="3" fill="#FFF5ED" stroke="#98536A" strokeWidth="1.5" />
      <path d="M84 46.5 91 50 84 53.5" fill="none" stroke="#7A2E46" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      {/* Mini calendar */}
      <rect x="6" y="13" width="22" height="20" rx="4" fill="#FFF8F3" stroke="#8C3A52" strokeWidth="1.4" />
      <path d="M6 19.5h22" stroke="#8C3A52" strokeWidth="1.3" />
      <path d="M12 10.5v5M22 10.5v5" stroke="#8C3A52" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="11.5" cy="24.5" r="1.2" fill="#D57A76" />
      <circle cx="17" cy="24.5" r="1.2" fill="#D57A76" />
      <circle cx="22.5" cy="24.5" r="1.2" fill="#C28D97" />
      <circle cx="11.5" cy="29" r="1.2" fill="#C28D97" />
      <circle cx="17" cy="29" r="1.2" fill="#C28D97" />
      {/* Destination pin */}
      <path
        d="M99 28c-5 0-9 3.9-9 8.8 0 6.2 9 15.2 9 15.2s9-9 9-15.2c0-4.9-4-8.8-9-8.8Z"
        fill="#B94B5E"
        stroke="#6B1E35"
        strokeWidth="1.3"
      />
      <circle cx="99" cy="36.6" r="3.4" fill="#FFF5ED" />
    </svg>
  );
}

function SeatMapArt() {
  return (
    <svg viewBox="0 0 132 66" className="about-feature-art" aria-hidden="true">
      {/* Bus shell */}
      <rect x="4" y="11" width="116" height="44" rx="11" fill="#FFF7F1" stroke="#8C3A52" strokeWidth="1.4" />
      <path d="M104 11c9 0 16 7 16 22s-7 22-16 22" fill="#FBE5D8" stroke="#8C3A52" strokeWidth="1.4" />
      <rect x="112" y="19" width="6" height="28" rx="3" fill="#FFF5ED" stroke="#8C3A52" strokeWidth="1.1" />
      {/* Rear deck */}
      <rect x="9" y="16" width="12" height="34" rx="4" fill="#F7DFD2" />
      {/* Left/top row seats */}
      {[26, 37, 48, 59, 70, 81].map((x, idx) => (
        <rect
          key={`t-${x}`}
          x={x}
          y="16"
          width="8.5"
          height="10"
          rx="2.2"
          fill={idx === 2 ? '#DE8A6E' : '#F4D8CE'}
          stroke="#8C3A52"
          strokeWidth="1.1"
        />
      ))}
      {/* Right/bottom row seats */}
      {[26, 37, 48, 59, 70, 81].map((x, idx) => (
        <rect
          key={`b-${x}`}
          x={x}
          y="40"
          width="8.5"
          height="10"
          rx="2.2"
          fill={idx === 4 ? '#B94B5E' : '#F4D8CE'}
          stroke="#8C3A52"
          strokeWidth="1.1"
        />
      ))}
      {/* Driver wheel */}
      <rect x="95" y="17" width="7" height="10" rx="2" fill="#E99A7D" stroke="#8C3A52" strokeWidth="1.1" />
      <rect x="95" y="39" width="7" height="10" rx="2" fill="#E99A7D" stroke="#8C3A52" strokeWidth="1.1" />
      <circle cx="107" cy="25" r="5" fill="#FFF5ED" stroke="#6B1E35" strokeWidth="1.3" />
      <path d="M107 20v5M103 27l4-2 4 2" stroke="#6B1E35" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

function WalletTicketArt() {
  return (
    <svg viewBox="0 0 124 66" className="about-feature-art" aria-hidden="true">
      {/* Angled ticket */}
      <g transform="rotate(-14 48 30)">
        <rect x="10" y="14" width="66" height="32" rx="4" fill="#FFF9F4" stroke="#8C3A52" strokeWidth="1.4" />
        <path d="M18 22h28M18 28h18" stroke="#D19A9E" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M58 14v32" stroke="#D8B3AB" strokeWidth="1.1" strokeDasharray="3 2.5" />
        {/* Barcode lines */}
        {[18, 22, 25, 29, 32, 36, 40, 44, 48].map((x, idx) => (
          <path
            key={x}
            d={`M${x} 34v8`}
            stroke="#591C33"
            strokeWidth={idx % 3 === 0 ? '2' : '1.1'}
          />
        ))}
        <circle cx="67" cy="25" r="4.5" fill="#FBE5D8" stroke="#98536A" strokeWidth="1.1" />
      </g>
      {/* Wallet */}
      <rect x="64" y="23" width="44" height="31" rx="6" fill="#9E2D4C" stroke="#531426" strokeWidth="1.3" />
      <path d="M68 23l24-8c2.6-.8 5.2.9 5.5 3.6l.5 4.4" fill="#D57A76" stroke="#531426" strokeWidth="1.2" />
      <rect x="92" y="34" width="18" height="10" rx="3.5" fill="#E99A7D" stroke="#531426" strokeWidth="1.2" />
      <circle cx="98" cy="39" r="1.8" fill="#531426" />
    </svg>
  );
}

function ConfirmedTicketArt() {
  return (
    <svg viewBox="0 0 124 66" className="about-feature-art" aria-hidden="true">
      {/* Main e-ticket card */}
      <rect x="8" y="16" width="98" height="38" rx="6" fill="#FFF9F4" stroke="#8C3A52" strokeWidth="1.4" />
      <path d="M76 16v38" stroke="#D8B3AB" strokeWidth="1.1" strokeDasharray="3 2.5" />
      {/* Mini bus icon */}
      <rect x="17" y="24" width="10" height="8" rx="2" fill="#F6DFD2" stroke="#6B1E35" strokeWidth="1.2" />
      <path d="M17 28h10" stroke="#6B1E35" strokeWidth="1" />
      <circle cx="19.5" cy="33" r="1" fill="#6B1E35" />
      <circle cx="24.5" cy="33" r="1" fill="#6B1E35" />
      {/* Lines */}
      <path d="M32 25.5h34" stroke="#8C3A52" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M32 31h20" stroke="#D8B3AB" strokeWidth="2" strokeLinecap="round" />
      {/* Passenger row */}
      <circle cx="22" cy="42.5" r="3" fill="#B94B5E" />
      <path d="M17.5 48c.7-2.6 8.3-2.6 9 0" fill="#B94B5E" />
      <path d="M32 42h30M32 47h18" stroke="#D8B3AB" strokeWidth="2" strokeLinecap="round" />
      {/* Stub pills */}
      <rect x="83" y="26" width="15" height="4" rx="2" fill="#E99A7D" />
      <rect x="83" y="42" width="14" height="3" rx="1.5" fill="#F1C9B8" />
      <rect x="83" y="47" width="10" height="3" rx="1.5" fill="#E9B18C" />
      {/* Check badge */}
      <circle cx="101" cy="18" r="9.5" fill="#C44D63" stroke="#FFF5ED" strokeWidth="2.2" />
      <path d="M97.2 18.2 99.8 20.8 105 15.6" fill="none" stroke="#FFF5ED" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const features = [
  {
    icon: CalendarDays,
    art: RouteArt,
    title: 'Find a service',
    detail: 'Compare route schedules, departure times, sample fares and current seat availability.',
  },
  {
    icon: Armchair,
    art: SeatMapArt,
    title: 'Choose your seat',
    detail: 'Review the seat map and confirm availability before placing a reservation.',
  },
  {
    icon: Ticket,
    art: WalletTicketArt,
    title: 'Keep your plans close',
    detail: 'Return to your booking with its reference, or keep it together in your passenger account.',
  },
  {
    icon: ShieldCheck,
    art: ConfirmedTicketArt,
    title: 'Clear booking details',
    detail: 'Review your itinerary and passenger information after the booking service confirms it.',
  },
];

export function AboutPage() {
  return <main className="page-shell page-shell-wide">
    <section className="about-hero">
      <div className="about-hero-copy"><p className="page-eyebrow page-eyebrow-light">A little about AUVORA</p><h1>A better way<br /><em>to get there.</em></h1><p>Thoughtfully chosen routes, clear trip details and a calmer way to plan your next bus journey.</p><Link to="/search" className="premium-link-button">Explore bus tickets <ArrowRight size={17} /></Link></div>
      <div className="about-hero-note"><span>AUVORA</span><span>Travel, considered.</span></div>
    </section>
    <section className="about-intro">
      <div>
        <p className="page-eyebrow">How it works</p>
        <h2>A simpler journey from search to seat.</h2>
      </div>
      <p>AUVORA brings trip search, seat selection and reservation details into one focused experience. Route and booking information is supplied by the booking service, so you can review the details before you continue.</p>
    </section>
    <section className="about-feature-grid" aria-label="Booking features">
      {features.map(({ icon: Icon, art: Art, title, detail }, index) => (
        <article key={title} className="about-feature">
          <div className="about-feature-top">
            <span className="about-feature-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.9} /></span>
            <Art />
            <span className="about-feature-index">0{index + 1}</span>
          </div>
          <h3>{title}</h3>
          <p>{detail}</p>
        </article>
      ))}
    </section>
  </main>;
}
