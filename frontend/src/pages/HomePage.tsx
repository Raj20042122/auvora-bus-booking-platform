import { ArrowRight, Armchair, Clock3, MapPin, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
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
const destinationPhotos: Record<string, string> = {
  Manali: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=1200&q=85',
  Jaipur: 'https://images.unsplash.com/photo-1578999935853-4ec5fa6c1f60?auto=format&fit=crop&w=1200&q=85',
  Chandigarh: 'https://images.unsplash.com/photo-1697308539764-74be3e4bb76b?auto=format&fit=crop&w=1200&q=85',
  Amritsar: 'https://images.unsplash.com/photo-1761924422461-2aad2800020b?auto=format&fit=crop&w=1200&q=85',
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

  const destinations = useMemo(() => {
    const seen = new Set<string>();
    return featured.filter((route) => {
      const key = route.destination.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 3);
  }, [featured]);

  const search = (values: { routeId?: number; origin: string; destination: string; travelDate: string }) => {
    const params = new URLSearchParams({ travel_date: values.travelDate, origin: values.origin, destination: values.destination });
    if (values.routeId) params.set('route_id', String(values.routeId));
    navigate(`/search?${params.toString()}`);
  };

  const displayName = account ? account.full_name.trim() || 'Traveller' : '';

  return <>
    <section className="home-hero relative isolate overflow-hidden text-white">
      <Header overHero />
      <div className="home-hero-content">
        <p className="home-hero-eyebrow">Travel by Auvora</p>
        {authLoading ? <p className="home-hero-loading" role="status" aria-live="polite">Loading your welcome…</p> : <h1 className="home-hero-title">{account ? <>Welcome, <span className="home-hero-accent">{displayName}.</span></> : <>Your journey, <span className="home-hero-accent">your way.</span></>}</h1>}
      </div>
    </section>

    <div className="home-search-wrap">
      <div className="mx-auto w-full max-w-none px-5 sm:px-8 lg:px-10 2xl:px-10">
        <section className="home-search-card w-full min-w-0 rounded-2xl border border-line p-5 shadow-[0_24px_70px_rgba(41,19,35,.15)] sm:p-8" aria-labelledby="search-title">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <div><h2 id="search-title" className="text-2xl font-bold tracking-tight text-ink">Book bus tickets</h2></div>
            <Link to="/bookings" className="inline-flex items-center gap-2 text-sm font-semibold text-blue transition hover:text-blue-700">My Bookings <ArrowRight size={16} /></Link>
          </div>
          {loading ? <Loading label="Loading routes…" /> : error ? <Alert tone="error">{error}</Alert> : <TripSearchForm routes={routes} initialDate={localDate(1)} onSearch={search} />}
        </section>
      </div>
    </div>

    <main className="mx-auto max-w-7xl px-5 pb-20 pt-16 sm:px-8 lg:px-10">
      <section className="popular-journeys" aria-labelledby="routes-title">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-blue">A good place to start</p><h2 id="routes-title" className="text-3xl font-bold tracking-tight text-ink">Popular journeys</h2><p className="mt-2 text-sm text-muted">Explore routes available in our current schedule.</p></div><Link to="/search" className="inline-flex items-center gap-2 text-sm font-semibold text-blue hover:text-blue-700">See all trips <ArrowRight size={16} /></Link></div>
        {loading ? <Loading label="Finding popular routes…" /> : error ? null : featured.length ? <div className="journey-grid">{featured.map((route) => <button key={route.id} type="button" onClick={() => navigate(`/search?route_id=${route.id}`)} className="journey-card">
          <span className="journey-card-art">{journeyArtwork[route.destination] ? <img src={journeyArtwork[route.destination]} alt="" loading="lazy" /> : <JourneyIllustration origin={route.origin} destination={route.destination} />}</span>
          <span className="journey-card-body">
            <span className="journey-card-title">{route.origin} <span aria-hidden="true">→</span> {route.destination}</span>
            <span className="journey-card-meta"><MapPin size={17} /> {route.origin} – {route.destination} Route</span>
            <span className="journey-card-description">{route.origin === 'Delhi' ? journeyDescriptions[route.destination] || `Explore ${route.destination}` : `${route.distance_km ? `${route.distance_km} km · ` : ''}Explore ${route.destination}`}</span>
            <span className="journey-card-arrow" aria-hidden="true"><ArrowRight size={20} /></span>
          </span>
        </button>)}</div> : <p className="rounded-xl border border-line bg-white p-6 text-sm text-muted">Route schedules are being updated. Use trip search to check again soon.</p>}
      </section>

      {destinations.length > 0 && <section className="home-destinations mt-16" aria-labelledby="destination-title"><div className="home-destinations-heading"><div className="home-destinations-eyebrow"><span aria-hidden="true" />Pick your next escape</div><h2 id="destination-title">Places worth the ride</h2></div><div className="grid gap-5 md:grid-cols-3">{destinations.map((route) => <button key={route.id} type="button" aria-label={`Search trips from ${route.origin} to ${route.destination}`} onClick={() => navigate(`/search?route_id=${route.id}`)} className="destination-image group relative flex min-h-64 items-end overflow-hidden rounded-2xl bg-dark-navy p-6 text-left text-white shadow-card" style={{ backgroundImage: `url("${destinationPhotos[route.destination] || destinationPhotos.Chandigarh}")` }}><span className="destination-card-copy relative z-10"><span className="destination-origin">From {route.origin}</span><span className="destination-name">{route.destination}</span></span><span className="destination-arrow" aria-hidden="true"><ArrowRight size={20} /></span></button>)}</div></section>}

      <section className="home-benefits mt-10 grid gap-5 rounded-2xl sm:grid-cols-3" aria-label="Booking information"><div className="home-benefit"><span className="home-benefit-icon"><Armchair size={22} /></span><div><h3>Choose your seat</h3><p>See the seat map before you confirm your trip.</p></div></div><div className="home-benefit"><span className="home-benefit-icon"><Clock3 size={22} /></span><div><h3>Know the details</h3><p>Review departure and arrival information while booking.</p></div></div><div className="home-benefit"><span className="home-benefit-icon"><ShieldCheck size={22} /></span><div><h3>Keep plans handy</h3><p>Retrieve your booking and PNR whenever you need it.</p></div></div></section>

      <section className="home-final-cta mt-10 flex flex-col items-start justify-between gap-5 rounded-2xl text-white sm:flex-row sm:items-center"><div><p>Ready when you are</p><h2>Your next trip starts here.</h2></div><Button onClick={() => document.getElementById('search-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Plan your journey <ArrowRight size={17} /></Button></section>
    </main>
  </>;
}
