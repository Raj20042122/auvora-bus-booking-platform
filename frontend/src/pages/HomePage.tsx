import { ArrowRight, Armchair, BusFront, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { GuestBookingLookup } from '../components/booking/GuestBookingLookup';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { TripSearchForm } from '../components/trips/TripSearchForm';
import { JourneyIllustration } from '../components/trips/JourneyIllustration';
import { Header } from '../components/layout/Header';
import { useAuth } from '../contexts/AuthContext';
import { tripsApi } from '../services/trips';
import type { RouteDto } from '../types/api';
import { localDate } from '../utils/dates';

const routePriority = ['Delhi-Jaipur', 'Delhi-Agra', 'Delhi-Chandigarh', 'Delhi-Amritsar'];
const journeyArtwork: Record<string, string> = {
  Jaipur: '/images/journey-jaipur.webp',
  Agra: '/images/journey-agra.webp',
  Chandigarh: '/images/journey-chandigarh.webp',
  Amritsar: '/images/journey-amritsar.webp',
};
const journeyDescriptions: Record<string, string> = {
  Jaipur: 'Capital to the Pink City',
  Agra: 'Capital to the City of Taj',
  Chandigarh: 'Capital to the City Beautiful',
  Amritsar: 'Capital to the Spiritual City',
};

function HeroEyebrowOrnament({ flipped = false }: { flipped?: boolean }) {
  return (
    <svg
      className={`home-hero-ornament${flipped ? ' home-hero-ornament-right' : ''}`}
      viewBox="0 0 116 28"
      fill="none"
      aria-hidden="true"
    >
      <line x1="0" y1="14" x2="88" y2="14" stroke="currentColor" strokeWidth="1.25" strokeOpacity="0.9" />
      <line x1="42" y1="10.5" x2="86" y2="10.5" stroke="currentColor" strokeWidth="0.95" strokeOpacity="0.72" />
      <line x1="42" y1="17.5" x2="86" y2="17.5" stroke="currentColor" strokeWidth="0.95" strokeOpacity="0.72" />
      <g transform="translate(102 14)" stroke="currentColor" strokeWidth="1.15" strokeLinejoin="round">
        <path d="M0 -12.5 L2.1 -2.9 L12.5 0 L2.1 2.9 L0 12.5 L-2.1 2.9 L-12.5 0 L-2.1 -2.9 Z" fill="rgba(245,155,130,0.14)" />
        <path d="M-7.6 -7.6 L-1.6 -2.4 M7.6 -7.6 L1.6 -2.4 M7.6 7.6 L1.6 2.4 M-7.6 7.6 L-1.6 2.4" strokeOpacity="0.88" />
        <circle cx="0" cy="0" r="2.7" fill="#321329" />
      </g>
    </svg>
  );
}

export function HomePage() {
  const { account, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [routes, setRoutes] = useState<RouteDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([tripsApi.routes(), tripsApi.cities()])
      .then(([routeData]) => { if (active) setRoutes(routeData); })
      .catch(() => { if (active) setError('We could not load routes just now. Please try again in a moment.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const featured = useMemo(() => {
    const available = routes.filter((route) => route.status?.toLowerCase() !== 'inactive');
    const ordered = routePriority.map((name) => available.find((route) => `${route.origin}-${route.destination}`.toLowerCase() === name.toLowerCase())).filter((route): route is RouteDto => Boolean(route));
    return [...ordered, ...available.filter((route) => !ordered.some((item) => item.id === route.id))].slice(0, 4);
  }, [routes]);

  const search = (values: { routeId?: number; origin: string; destination: string; travelDate: string }) => {
    const params = new URLSearchParams({ travel_date: values.travelDate, origin: values.origin, destination: values.destination });
    if (values.routeId) params.set('route_id', String(values.routeId));
    navigate(`/search?${params.toString()}`);
  };

  const displayName = account ? account.full_name.trim() || 'Traveller' : '';

  return <>
    <div className="home-opening">
    <section className="home-hero relative isolate overflow-hidden text-white">
      <Header overHero />
      <div className="home-hero-content">
        <svg className="home-hero-svg-defs" width="0" height="0" aria-hidden="true">
          <defs>
            <filter id="auvora-inline-serif" x="-12%" y="-18%" width="124%" height="136%" colorInterpolationFilters="sRGB">
              <feMorphology in="SourceAlpha" operator="erode" radius="2.4" result="coreMask" />
              <feComposite in="SourceGraphic" in2="coreMask" operator="out" result="rails" />
              <feComponentTransfer in="SourceGraphic" result="dimFill">
                <feFuncA type="linear" slope="0.22" />
              </feComponentTransfer>
              <feComposite in="dimFill" in2="coreMask" operator="in" result="softCore" />
              <feMerge result="engraved">
                <feMergeNode in="softCore" />
                <feMergeNode in="rails" />
              </feMerge>
              <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="glowBlur" />
              <feComponentTransfer in="glowBlur" result="glowSoft">
                <feFuncA type="linear" slope="0.34" />
              </feComponentTransfer>
              <feMerge>
                <feMergeNode in="glowSoft" />
                <feMergeNode in="engraved" />
              </feMerge>
            </filter>
          </defs>
        </svg>
        <p className="home-hero-eyebrow">
          <HeroEyebrowOrnament />
          <span>Travel by Auvora</span>
          <HeroEyebrowOrnament flipped />
        </p>
        {authLoading ? <p className="home-hero-loading" role="status" aria-live="polite">Loading your welcome…</p> : <h1 className="home-hero-title">{account ? <>Welcome, <span className="home-hero-accent home-hero-name">{displayName}.</span></> : <>Your journey, <span className="home-hero-accent">your way.</span></>}</h1>}
      </div>
    </section>

    <div className="home-search-wrap">
      <div className="home-search-container">
        <section className="home-search-card" aria-labelledby="search-title">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div className="home-search-heading"><span className="home-search-icon" aria-hidden="true"><BusFront size={22} /></span><h2 id="search-title">Book bus tickets</h2></div>
            <Link to="/bookings" className="inline-flex items-center gap-2 text-sm font-semibold text-blue transition hover:text-blue-700">My Bookings <ArrowRight size={16} /></Link>
          </div>
          {loading ? <Loading label="Loading routes…" /> : error ? <Alert tone="error">{error}</Alert> : <TripSearchForm routes={routes} initialDate={localDate(1)} onSearch={search} />}
        </section>
      </div>
    </div>
    </div>

    <main className="mx-auto max-w-7xl px-5 pb-20 pt-16 sm:px-8 lg:px-10">
      <section className="popular-journeys" aria-labelledby="routes-title">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-blue">A good place to start</p><h2 id="routes-title" className="text-3xl font-bold tracking-tight text-ink">Popular journeys</h2><p className="mt-2 text-sm text-muted">Explore routes available in our current schedule.</p></div><Link to="/search" className="inline-flex items-center gap-2 text-sm font-semibold text-blue hover:text-blue-700">See all trips <ArrowRight size={16} /></Link></div>
        {loading ? <Loading label="Finding popular routes…" /> : error ? null : featured.length ? <div className="journey-grid">{featured.map((route) => <button key={route.id} type="button" onClick={() => search({ routeId: route.id, origin: route.origin, destination: route.destination, travelDate: localDate(1) })} className="journey-card">
          <span className="journey-card-art">{journeyArtwork[route.destination] ? <img src={journeyArtwork[route.destination]} alt="" loading="lazy" /> : <JourneyIllustration origin={route.origin} destination={route.destination} />}</span>
          <span className="journey-card-body">
            <span className="journey-card-title">{route.origin} <span aria-hidden="true">→</span> {route.destination}</span>
            <span className="journey-card-meta"><MapPin size={17} /> {route.origin} – {route.destination} Route</span>
            <span className="journey-card-description">{route.origin === 'Delhi' ? journeyDescriptions[route.destination] || `Explore ${route.destination}` : `${route.distance_km ? `${route.distance_km} km · ` : ''}Explore ${route.destination}`}</span>
            <span className="journey-card-arrow" aria-hidden="true"><ArrowRight size={20} /></span>
          </span>
        </button>)}</div> : <p className="rounded-xl border border-line bg-white p-6 text-sm text-muted">Route schedules are being updated. Use trip search to check again soon.</p>}
      </section>


      <div className="mt-10"><GuestBookingLookup defaultOpen /></div>

      <section className="home-benefits mt-10 grid gap-5 rounded-2xl sm:grid-cols-3" aria-label="Booking information"><div className="home-benefit"><span className="home-benefit-icon"><Armchair size={22} /></span><div><h3>Choose your seat</h3><p>See the seat map before you confirm your trip.</p></div></div><div className="home-benefit"><span className="home-benefit-icon"><Clock3 size={22} /></span><div><h3>Know the details</h3><p>Review departure and arrival information while booking.</p></div></div><div className="home-benefit"><span className="home-benefit-icon"><ShieldCheck size={22} /></span><div><h3>Keep plans handy</h3><p>Retrieve your booking and PNR whenever you need it.</p></div></div></section>

      <section className="home-final-cta mt-12">
        <svg className="home-final-cta-art" viewBox="0 0 640 190" fill="none" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
          <path d="M-20 165 C150 130, 250 48, 430 58 C515 62, 570 36, 650 12" stroke="rgba(242,197,165,0.28)" strokeWidth="1.6" strokeDasharray="6 7" strokeLinecap="round" />
          <path d="M120 192 C280 144, 410 120, 655 112" stroke="rgba(242,197,165,0.16)" strokeWidth="1.3" />
          {/* Subtle wireframe luxury coach silhouette */}
          <g transform="translate(332,96)" stroke="rgba(242,197,165,0.24)" strokeWidth="1.25" strokeLinejoin="round">
            <path d="M8 42 V14 Q8 4 20 4 H108 Q120 4 125 14 L132 28 V42 H8 Z" fill="rgba(255,245,237,0.03)" />
            <path d="M18 12 H44 V26 H16 Z M50 12 H76 V26 H50 Z M82 12 H112 L119 26 H82 Z" />
            <path d="M8 32 H132" strokeOpacity="0.55" />
            <circle cx="34" cy="44" r="9" fill="#5b1833" />
            <circle cx="34" cy="44" r="4" />
            <circle cx="104" cy="44" r="9" fill="#5b1833" />
            <circle cx="104" cy="44" r="4" />
          </g>
          <circle cx="242" cy="92" r="4" fill="#F2C5A5" fillOpacity="0.45" />
          <circle cx="430" cy="58" r="5" fill="#FFF5ED" fillOpacity="0.82" />
          <circle cx="430" cy="58" r="12" stroke="#F2C5A5" strokeOpacity="0.32" strokeWidth="1.3" />
          <circle cx="566" cy="36" r="3.5" fill="#F2C5A5" fillOpacity="0.5" />
        </svg>
        <div className="home-final-cta-content">
          <div className="home-final-cta-copy">
            <p className="home-final-cta-eyebrow"><i aria-hidden="true" />Ready when you are</p>
            <h2>Your next trip <em>starts here.</em></h2>
            <p className="home-final-cta-sub">Pick your route, choose your preferred seat, and receive your PDF e-ticket right away.</p>
          </div>
          <Button className="home-final-cta-btn" onClick={() => document.getElementById('search-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Plan your journey <ArrowRight size={17} /></Button>
        </div>
      </section>
    </main>
  </>;
}
