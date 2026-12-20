import { Armchair, ArrowRight, CalendarDays, ShieldCheck, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';

function RouteArt() {
  return (
    <svg viewBox="0 0 128 72" className="about-feature-art" aria-hidden="true">
      <ellipse cx="64" cy="60" rx="50" ry="7" fill="#FAE9DF" />
      <path
        d="M27 25 C49 10, 68 15, 62 29 C56 41, 39 36, 39 46 C39 56, 67 54, 95 54"
        fill="none"
        stroke="#8C3A52"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="60" cy="28" r="3.4" fill="#FFF8F3" stroke="#98536A" strokeWidth="1.6" />
      <circle cx="39" cy="46" r="3.4" fill="#FFF8F3" stroke="#98536A" strokeWidth="1.6" />
      <path d="M90 50.2 98 54 90 57.8" fill="none" stroke="#8C3A52" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      {/* Mini calendar */}
      <rect x="9" y="15" width="25" height="22" rx="4.5" fill="#FFFFFF" stroke="#8C3A52" strokeWidth="1.5" />
      <path d="M9 22h25" stroke="#8C3A52" strokeWidth="1.4" />
      <path d="M16 12v5.5M27 12v5.5" stroke="#8C3A52" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="15.5" cy="27.5" r="1.4" fill="#DF7F7A" />
      <circle cx="21.5" cy="27.5" r="1.4" fill="#DF7F7A" />
      <circle cx="27.5" cy="27.5" r="1.4" fill="#C99CA4" />
      <circle cx="15.5" cy="32.5" r="1.4" fill="#C99CA4" />
      <circle cx="21.5" cy="32.5" r="1.4" fill="#C99CA4" />
      {/* Destination pin */}
      <path
        d="M106 28c-5.6 0-10 4.4-10 9.8 0 6.8 10 16.5 10 16.5s10-9.7 10-16.5c0-5.4-4.4-9.8-10-9.8Z"
        fill="#B9435B"
        stroke="#6B1E35"
        strokeWidth="1.4"
      />
      <circle cx="106" cy="37.5" r="3.8" fill="#FFF5ED" />
    </svg>
  );
}

function SeatMapArt() {
  return (
    <svg viewBox="0 0 144 72" className="about-feature-art" aria-hidden="true">
      <ellipse cx="72" cy="61" rx="58" ry="6.5" fill="#FAE9DF" />
      {/* Clean rounded coach shell */}
      <rect x="6" y="13" width="128" height="44" rx="12" fill="#FFFFFF" stroke="#8C3A52" strokeWidth="1.5" />
      {/* Windshield curve & driver cabin divider */}
      <path d="M108 13v44" stroke="#E5C8BF" strokeWidth="1.3" strokeDasharray="3 2.5" />
      <path d="M126 16c5 5 8 12 8 19s-3 14-8 19" fill="#FBE5D8" />
      <rect x="126" y="21" width="5" height="28" rx="2.5" fill="#FFF5ED" stroke="#8C3A52" strokeWidth="1.15" />
      {/* Rear row bench */}
      <rect x="11" y="19" width="10" height="32" rx="4" fill="#F5DCD1" stroke="#CFA69C" strokeWidth="1" />
      {/* Upper seats */}
      {[27, 40, 53, 66, 79, 92].map((x, idx) => (
        <rect
          key={`t-${x}`}
          x={x}
          y="18.5"
          width="9.5"
          height="11"
          rx="2.6"
          fill={idx === 2 ? '#E38E72' : '#F6DDD3'}
          stroke={idx === 2 ? '#9E3E30' : '#A96272'}
          strokeWidth="1.15"
        />
      ))}
      {/* Lower seats */}
      {[27, 40, 53, 66, 79, 92].map((x, idx) => (
        <rect
          key={`b-${x}`}
          x={x}
          y="40.5"
          width="9.5"
          height="11"
          rx="2.6"
          fill={idx === 4 ? '#B9435B' : '#F6DDD3'}
          stroke={idx === 4 ? '#6B1E35' : '#A96272'}
          strokeWidth="1.15"
        />
      ))}
      {/* Aisle hint */}
      <path d="M27 35h75" stroke="#F0D8CE" strokeWidth="1.1" strokeDasharray="3 4" />
      {/* Steering wheel cleanly inside driver cabin */}
      <circle cx="117" cy="26" r="5.5" fill="#FFF8F3" stroke="#6B1E35" strokeWidth="1.4" />
      <path d="M117 20.5v5.5M112.5 28.5l4.5-2.5 4.5 2.5" stroke="#6B1E35" strokeWidth="1.3" strokeLinecap="round" />
      <rect x="112.5" y="40.5" width="8.5" height="10.5" rx="2.5" fill="#E99A7D" stroke="#8C3A52" strokeWidth="1.1" />
    </svg>
  );
}

function WalletTicketArt() {
  return (
    <svg viewBox="0 0 132 72" className="about-feature-art" aria-hidden="true">
      <ellipse cx="66" cy="60" rx="50" ry="7" fill="#FAE9DF" />
      {/* Angled ticket */}
      <g transform="rotate(-13 50 32)">
        <rect x="11" y="16" width="70" height="33" rx="4.5" fill="#FFFFFF" stroke="#8C3A52" strokeWidth="1.5" />
        <path d="M20 24h30M20 30h20" stroke="#D19A9E" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M62 16v33" stroke="#DCBBB3" strokeWidth="1.15" strokeDasharray="3 2.5" />
        {[20, 24, 27, 31, 34, 38, 42, 46, 50].map((x, idx) => (
          <path
            key={x}
            d={`M${x} 36v8.5`}
            stroke="#591C33"
            strokeWidth={idx % 3 === 0 ? '2' : '1.15'}
          />
        ))}
        <circle cx="71" cy="27" r="4.5" fill="#FBE5D8" stroke="#98536A" strokeWidth="1.15" />
      </g>
      {/* Wallet */}
      <rect x="68" y="25" width="46" height="32" rx="6.5" fill="#9E2D4C" stroke="#531426" strokeWidth="1.4" />
      <path d="M72 25l25-8.5c2.7-.9 5.5.9 5.8 3.8l.5 4.7" fill="#DF7F7A" stroke="#531426" strokeWidth="1.3" />
      <rect x="97" y="36" width="19" height="10.5" rx="3.8" fill="#E9B18C" stroke="#531426" strokeWidth="1.25" />
      <circle cx="103.5" cy="41.2" r="1.9" fill="#531426" />
    </svg>
  );
}

function ConfirmedTicketArt() {
  return (
    <svg viewBox="0 0 132 72" className="about-feature-art" aria-hidden="true">
      <ellipse cx="66" cy="60" rx="52" ry="7" fill="#FAE9DF" />
      {/* Main e-ticket card */}
      <rect x="10" y="18" width="104" height="38" rx="6.5" fill="#FFFFFF" stroke="#8C3A52" strokeWidth="1.5" />
      <path d="M82 18v38" stroke="#DCBBB3" strokeWidth="1.15" strokeDasharray="3 2.5" />
      {/* Mini bus icon */}
      <rect x="20" y="26.5" width="11" height="8.5" rx="2.2" fill="#F6DFD2" stroke="#6B1E35" strokeWidth="1.25" />
      <path d="M20 30.8h11" stroke="#6B1E35" strokeWidth="1.05" />
      <circle cx="22.8" cy="36" r="1.1" fill="#6B1E35" />
      <circle cx="28.2" cy="36" r="1.1" fill="#6B1E35" />
      {/* Journey lines */}
      <path d="M36 28.5h36" stroke="#8C3A52" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M36 34.5h22" stroke="#D8B3AB" strokeWidth="2.1" strokeLinecap="round" />
      {/* Passenger row */}
      <circle cx="25.5" cy="45" r="3.2" fill="#B9435B" />
      <path d="M20.5 51c.8-2.8 9.2-2.8 10 0" fill="#B9435B" />
      <path d="M36 44.5h32M36 49.5h20" stroke="#D8B3AB" strokeWidth="2.1" strokeLinecap="round" />
      {/* Stub pills */}
      <rect x="89" y="28" width="16" height="4.2" rx="2.1" fill="#E99A7D" />
      <rect x="89" y="44" width="15" height="3.2" rx="1.6" fill="#F1C9B8" />
      <rect x="89" y="49.5" width="10.5" height="3.2" rx="1.6" fill="#E9B18C" />
      {/* Check badge */}
      <circle cx="108" cy="20" r="10.5" fill="#B9435B" stroke="#FFF5ED" strokeWidth="2.4" />
      <path d="M104 20.2 106.8 23 112.5 17.3" fill="none" stroke="#FFF5ED" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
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
    detail: 'Review the live seat map, deck layout and availability before confirming your seats.',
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
    detail: 'Review your itinerary, PDF e-ticket and passenger information after confirmation.',
  },
];

export function AboutPage() {
  return <>
    <section className="about-hero">
      <div className="about-hero-art" aria-hidden="true">
        <img src="/images/auvora-about-coach.webp" alt="" />
      </div>
      <div className="about-hero-inner">
        <div className="about-hero-copy">
          <p className="about-hero-eyebrow"><i aria-hidden="true" />A little about AUVORA</p>
          <h1>A better way<br /><em>to get there.</em></h1>
          <p>Thoughtfully chosen routes, clear trip details and a calmer way to plan your next bus journey.</p>
          <Link to="/search" className="about-hero-btn">Explore bus tickets <ArrowRight size={17} /></Link>
        </div>
      </div>
    </section>
    <main className="page-shell page-shell-wide about-page-main">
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
            <span className="about-feature-icon" aria-hidden="true"><Icon size={23} strokeWidth={2} /></span>
            <span className="about-feature-index">0{index + 1}</span>
          </div>
          <div className="about-feature-stage">
            <Art />
          </div>
          <h3>{title}</h3>
          <p>{detail}</p>
        </article>
      ))}
    </section>
  </main>
  </>;
}
