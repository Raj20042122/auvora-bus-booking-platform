import { ArrowRight, Armchair, BusFront, CircleCheck, Clock3, MapPin, ShieldCheck, TicketCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { TripSearchForm } from '../components/trips/TripSearchForm';
import { useAuth } from '../contexts/AuthContext';
import { tripsApi } from '../services/trips';
import type { RouteDto } from '../types/api';
import { localDate } from '../utils/dates';

const routePriority = ['Delhi-Chandigarh', 'Delhi-Jaipur', 'Delhi-Amritsar', 'Chandigarh-Amritsar'];
const destinationPhotos: Record<string, string> = {
  Manali: 'https://images.unsplash.com/photo-1626621341517-bbf3d9990a23?auto=format&fit=crop&w=900&q=82',
  Jaipur: 'https://images.unsplash.com/photo-1599661046827-dacff0c0fdd2?auto=format&fit=crop&w=900&q=82',
  Chandigarh: 'https://images.unsplash.com/photo-1587474260584-136574528ed5?auto=format&fit=crop&w=900&q=82',
  Amritsar: 'https://images.unsplash.com/photo-1514222134-b57cbb8ce073?auto=format&fit=crop&w=900&q=82',
};

export function HomePage() {
  const { account } = useAuth();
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

  const firstName = account?.full_name.trim().split(/\s+/)[0];

  return <>
    <section className="home-hero relative isolate overflow-hidden text-white">
      <div className="mx-auto grid min-h-[430px] max-w-7xl content-center gap-10 px-5 pb-28 pt-16 sm:px-8 lg:grid-cols-[1.1fr_.9fr] lg:px-10 lg:pb-32">
        <div className="max-w-2xl self-center">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold uppercase tracking-[.15em] text-white/90 backdrop-blur-sm"><BusFront size={16} /> Travel well, arrive ready</div>
          {firstName && <p className="mb-3 text-sm font-medium text-white/75">Welcome back, {firstName}.</p>}
          <h1 className="max-w-xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-[3.65rem]">Your journey,<br /><span className="home-hero-accent">your way.</span></h1>
          <p className="mt-5 max-w-lg text-base leading-7 text-white/80 sm:text-lg">Thoughtfully chosen routes and an easier way to get where life is taking you.</p>
          <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-white/85">
            <span className="inline-flex items-center gap-2"><CircleCheck size={17} className="text-terracotta" /> Clear trip details</span>
            <span className="inline-flex items-center gap-2"><TicketCheck size={17} className="text-terracotta" /> Manage bookings online</span>
          </div>
        </div>
        <div className="hidden items-center justify-center lg:flex" aria-hidden="true">
          <div className="relative grid size-72 place-items-center rounded-full border border-white/15 bg-white/[.06]">
            <div className="grid size-52 place-items-center rounded-full border border-white/15 bg-white/[.07] shadow-2xl backdrop-blur-sm"><BusFront size={94} strokeWidth={1.1} className="text-[#F6EDE0]" /></div>
            <span className="absolute right-2 top-8 rounded-full border border-white/15 bg-slate-blue/90 px-4 py-2 text-sm text-white shadow-lg"><MapPin size={15} className="mr-1 inline text-terracotta" /> Good things await</span>
          </div>
        </div>
      </div>
    </section>

    <div className="relative z-10 mx-auto -mt-20 max-w-7xl px-5 sm:px-8 lg:px-10">
      <section className="home-search-card rounded-2xl border border-line p-5 shadow-[0_24px_70px_rgba(13,29,45,.15)] sm:p-8" aria-labelledby="search-title">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div><p className="mb-1 text-xs font-bold uppercase tracking-[.16em] text-blue">Plan your trip</p><h2 id="search-title" className="text-2xl font-bold tracking-tight text-ink">Where would you like to go?</h2></div>
          <Link to="/bookings" className="inline-flex items-center gap-2 text-sm font-semibold text-blue transition hover:text-blue-700">Manage a booking <ArrowRight size={16} /></Link>
        </div>
        {loading ? <Loading label="Loading routes…" /> : error ? <Alert tone="error">{error}</Alert> : <TripSearchForm routes={routes} initialDate={localDate(1)} onSearch={search} />}
      </section>
    </div>

    <main className="mx-auto max-w-7xl px-5 pb-20 pt-16 sm:px-8 lg:px-10">
      <section aria-labelledby="routes-title">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-blue">A good place to start</p><h2 id="routes-title" className="text-3xl font-bold tracking-tight text-ink">Popular journeys</h2><p className="mt-2 text-sm text-muted">Explore routes available in our current schedule.</p></div><Link to="/search" className="inline-flex items-center gap-2 text-sm font-semibold text-blue hover:text-blue-700">See all trips <ArrowRight size={16} /></Link></div>
        {loading ? <Loading label="Finding popular routes…" /> : error ? null : featured.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{featured.map((route) => <button key={route.id} type="button" onClick={() => navigate(`/search?route_id=${route.id}`)} className="group rounded-2xl border border-line bg-white p-5 text-left shadow-card transition duration-200 hover:-translate-y-1 hover:border-terracotta/40 hover:shadow-[0_16px_35px_rgba(13,29,45,.11)]"><span className="mb-5 grid size-11 place-items-center rounded-xl bg-sky text-blue transition group-hover:bg-[#F2DDD0]"><BusFront size={21} /></span><span className="block text-base font-bold text-ink">{route.origin} <span className="font-normal text-muted">to</span> {route.destination}</span><span className="mt-2 flex items-center gap-2 text-sm text-muted">{route.distance_km ? <><MapPin size={14} /> {route.distance_km} km</> : 'Scheduled route'}<ArrowRight size={15} className="ml-auto text-blue transition group-hover:translate-x-1" /></span></button>)}</div> : <p className="rounded-xl border border-line bg-white p-6 text-sm text-muted">Route schedules are being updated. Use trip search to check again soon.</p>}
      </section>

      {destinations.length > 0 && <section className="mt-16" aria-labelledby="destination-title"><div className="mb-7"><p className="mb-2 text-xs font-bold uppercase tracking-[.16em] text-blue">Pick your next escape</p><h2 id="destination-title" className="text-3xl font-bold tracking-tight text-ink">Places worth the ride</h2></div><div className="grid gap-5 md:grid-cols-3">{destinations.map((route) => <button key={route.id} type="button" onClick={() => navigate(`/search?route_id=${route.id}`)} className="destination-image group relative flex min-h-64 items-end overflow-hidden rounded-2xl bg-dark-navy p-6 text-left text-white shadow-card" style={{ backgroundImage: `linear-gradient(0deg, rgba(13,29,45,.88), rgba(20,40,61,.02) 80%), url("${destinationPhotos[route.destination] || destinationPhotos.Chandigarh}")` }}><span className="relative z-10"><span className="mb-2 block text-sm text-white/75">From {route.origin}</span><span className="flex items-center gap-2 text-2xl font-bold">{route.destination}<ArrowRight size={19} className="transition group-hover:translate-x-1" /></span></span></button>)}</div></section>}

      <section className="mt-16 grid gap-5 rounded-2xl bg-[#EDE4D8] p-6 sm:grid-cols-3 sm:p-8" aria-label="Booking information"><div className="flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-blue"><Armchair size={20} /></span><div><h3 className="font-bold text-ink">Choose your seat</h3><p className="mt-1 text-sm leading-6 text-muted">See the seat map before you confirm your trip.</p></div></div><div className="flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-blue"><Clock3 size={20} /></span><div><h3 className="font-bold text-ink">Know the details</h3><p className="mt-1 text-sm leading-6 text-muted">Review departure and arrival information while booking.</p></div></div><div className="flex gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-blue"><ShieldCheck size={20} /></span><div><h3 className="font-bold text-ink">Keep plans handy</h3><p className="mt-1 text-sm leading-6 text-muted">Retrieve your booking and PNR whenever you need it.</p></div></div></section>

      <section className="mt-14 flex flex-col items-start justify-between gap-5 rounded-2xl bg-navy px-6 py-8 text-white sm:flex-row sm:items-center sm:px-9"><div><p className="text-sm font-semibold text-terracotta">Ready when you are</p><h2 className="mt-1 text-2xl font-bold">Your next trip starts here.</h2></div><Button onClick={() => document.getElementById('search-title')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>Plan your journey <ArrowRight size={17} /></Button></section>
    </main>
  </>;
}
