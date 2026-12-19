import { useEffect, useState } from 'react';
import { Armchair, ArrowRight, BadgeCheck, BusFront, CalendarCheck2, ChevronRight, CircleHelp, MapPinned, TicketCheck } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { Loading } from '../components/common/Loading';
import { TripSearchForm } from '../components/trips/TripSearchForm';
import { tripsApi } from '../services/trips';
import { apiErrorMessage } from '../services/apiClient';
import type { CityDto, RouteDto } from '../types/api';

const routePriority = [['Delhi', 'Chandigarh'], ['Delhi', 'Jaipur'], ['Delhi', 'Amritsar'], ['Chandigarh', 'Amritsar']];
const steps = [
  { icon: MapPinned, title: 'Search your route', detail: 'Choose your departure city, destination and journey date.' },
  { icon: Armchair, title: 'Choose available seats', detail: 'Check the bus layout and live seat availability before booking.' },
  { icon: TicketCheck, title: 'Manage with your PNR', detail: 'Retrieve a reservation or request a cancellation using its reference.' },
];

export function HomePage() {
  const navigate = useNavigate();
  const [routes, setRoutes] = useState<RouteDto[]>([]);
  const [cities, setCities] = useState<CityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([tripsApi.routes(), tripsApi.cities()]).then(([routeData, cityData]) => { if (active) { setRoutes(routeData); setCities(cityData); } })
      .catch((cause: unknown) => { if (active) setError(apiErrorMessage(cause, 'Routes could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const search = ({ routeId, origin, destination, travelDate }: { routeId?: number; origin: string; destination: string; travelDate: string }) => {
    const query = new URLSearchParams({ travel_date: travelDate, origin, destination });
    if (routeId) query.set('route_id', String(routeId));
    navigate(`/search?${query.toString()}`);
  };
  const prioritized = routePriority.map(([origin, destination]) => routes.find((route) => route.origin === origin && route.destination === destination)).filter((route): route is RouteDto => Boolean(route));
  const featured = [...prioritized, ...routes.filter((route) => !prioritized.some((item) => item.id === route.id))].slice(0, 6);

  return <>
    <section className="bg-blue text-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-9 sm:px-6 sm:py-11 lg:px-8">
        <div className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-[.14em] text-white/80">AUVORA BUS TICKETS</p>
          <h1 className="mt-2 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Your Journey, Your Way.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-white/90 sm:text-base">Find an intercity bus, choose your seats and keep your booking in one place.</p>
        </div>
        <div className="hidden shrink-0 items-center gap-3 rounded-lg border border-white/25 bg-white/10 px-4 py-3 text-sm font-medium sm:flex"><BusFront size={26} /><span>Intercity bus<br />ticket booking</span></div>
      </div>
    </section>

    <section className="relative z-10 mx-auto -mt-3 max-w-7xl px-4 sm:px-6 lg:px-8" aria-labelledby="search-heading">
      <div className="rounded-lg border border-line bg-white p-5 shadow-card sm:p-7">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-blue">Plan your trip</p><h2 id="search-heading" className="mt-1 font-display text-xl font-bold text-navy sm:text-2xl">Book bus tickets</h2></div><Link to="/bookings" className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue hover:text-blue-700">Manage a booking <ArrowRight size={15} /></Link></div>
        {error ? <Alert tone="error">{error}</Alert> : loading ? <Loading label="Loading cities and routes…" /> : <TripSearchForm routes={routes} onSearch={search} />}
      </div>
    </section>

    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-blue">From the booking service</p><h2 className="mt-2 font-display text-2xl font-bold text-navy">Routes to explore</h2><p className="mt-2 text-sm text-muted">Route suggestions from AUVORA’s current schedule data.</p></div><Link className="inline-flex items-center gap-1 text-sm font-semibold text-blue" to="/search">Search another route <ChevronRight size={16} /></Link></div>
      {loading ? <Loading label="Fetching routes…" /> : error ? <Alert tone="error">{error}</Alert> : featured.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{featured.map((route) => <button type="button" key={route.id} onClick={() => navigate(`/search?route_id=${route.id}`)} className="group flex min-h-20 items-center justify-between gap-4 rounded-lg border border-line bg-white px-4 py-4 text-left transition hover:border-blue/50 hover:shadow-card"><span className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-md bg-sky text-blue"><BusFront size={20} /></span><span><span className="block font-semibold text-navy">{route.origin} <ArrowRight className="mx-1 inline text-blue" size={14} /> {route.destination}</span><span className="mt-1 block text-xs text-muted">{route.distance_km ? `Approx. ${route.distance_km} km` : route.name}</span></span></span><ChevronRight size={17} className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-blue" /></button>)}</div> : <Alert tone="info">Routes will appear here as they become available in the booking service.</Alert>}
    </section>

    <section className="border-y border-line bg-white">
      <div className="mx-auto max-w-7xl px-4 py-9 sm:px-6 lg:px-8"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-blue">Browse destinations</p><h2 className="mt-2 font-display text-xl font-bold text-navy">Cities in the booking network</h2></div><Link to="/search" className="text-sm font-semibold text-blue">Start a search <ArrowRight size={14} className="ml-1 inline" /></Link></div><div className="mt-4 flex flex-wrap gap-2">{cities.slice(0, 12).map((city) => <button key={city.id} type="button" onClick={() => navigate(`/search?origin=${encodeURIComponent(city.name)}`)} className="rounded-md border border-line bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:border-blue hover:text-blue">{city.name}</button>)}</div></div>
    </section>

    <section className="border-y border-line bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.12em] text-blue">A straightforward booking flow</p><h2 className="mt-2 font-display text-2xl font-bold text-navy sm:text-3xl">From search to seat selection</h2></div>
        <div className="mt-7 grid gap-3 md:grid-cols-3">{steps.map(({ icon: Icon, title, detail }, index) => <article key={title} className="rounded-lg border border-line bg-white p-5"><div className="flex items-center justify-between"><span className="grid size-10 place-items-center rounded-md bg-sky text-blue"><Icon size={20} /></span><span className="text-xs font-bold tracking-[.14em] text-muted">0{index + 1}</span></div><h3 className="mt-4 font-semibold text-navy">{title}</h3><p className="mt-2 text-sm leading-6 text-muted">{detail}</p></article>)}</div>
      </div>
    </section>

    <section className="mx-auto grid max-w-7xl gap-6 px-4 py-12 sm:px-6 md:grid-cols-[1.2fr_.8fr] lg:px-8">
      <div className="rounded-lg border border-line bg-white p-5 sm:p-6"><p className="text-xs font-bold uppercase tracking-[.12em] text-blue">Why AUVORA</p><h2 className="mt-2 font-display text-xl font-bold text-navy">Clear details at each step</h2><div className="mt-5 grid gap-4 sm:grid-cols-2"><p className="flex gap-3 text-sm leading-6 text-slate-700"><BadgeCheck size={18} className="mt-0.5 shrink-0 text-success" />Seat availability comes from the booking service and is checked again before booking.</p><p className="flex gap-3 text-sm leading-6 text-slate-700"><CalendarCheck2 size={18} className="mt-0.5 shrink-0 text-success" />Use your PNR and booking contact to retrieve the reservation.</p></div><p className="mt-5 border-t border-line pt-4 text-xs leading-5 text-muted">Schedules, operators and fares shown in this project are simulated demonstration inventory. Distances and journey times are estimates; no real operator affiliation or payment service is connected.</p></div>
      <div className="rounded-lg border border-line bg-white p-5 sm:p-6"><span className="grid size-10 place-items-center rounded-md bg-sky text-blue"><CircleHelp size={20} /></span><h2 className="mt-4 font-display text-xl font-bold text-navy">Need help with a booking?</h2><p className="mt-2 text-sm leading-6 text-muted">Manage an existing reservation with the PNR and the email address or phone number used to book.</p><Link to="/bookings" className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-md bg-blue px-4 text-sm font-semibold text-white hover:bg-blue-700">Manage booking <ArrowRight size={15} /></Link></div>
    </section>
  </>;
}
