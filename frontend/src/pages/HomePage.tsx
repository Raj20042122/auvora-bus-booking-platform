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
        <p className="home-hero-eyebrow">Travel by Auvora</p>
        {authLoading ? <p className="home-hero-loading" role="status" aria-live="polite">Loading your welcome…</p> : <h1 className="home-hero-title">{account ? <>Welcome, <span className="home-hero-accent">{displayName}.</span></> : <>Your journey, <span className="home-hero-accent">your way.</span></>}</h1>}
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
        <svg className="home-final-cta-art" viewBox="0 0 560 180" fill="none" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
          <path d="M-20 156 C140 120, 220 44, 380 58 C460 65, 510 40, 580 18" stroke="rgba(233,177,140,0.22)" strokeWidth="1.5" strokeDasharray="5 7" strokeLinecap="round" />
          <path d="M80 190 C210 132, 310 92, 590 76" stroke="rgba(233,177,140,0.14)" strokeWidth="1.2" />
          <circle cx="214" cy="90" r="4" fill="#E9B18C" fillOpacity="0.45" />
          <circle cx="380" cy="58" r="5" fill="#FFF5ED" fillOpacity="0.7" />
          <circle cx="380" cy="58" r="11" stroke="#E9B18C" strokeOpacity="0.28" strokeWidth="1.2" />
          <circle cx="510" cy="40" r="3.5" fill="#E9B18C" fillOpacity="0.4" />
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
