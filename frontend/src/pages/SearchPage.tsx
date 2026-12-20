import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpDown, SearchX, SlidersHorizontal } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { Loading, TripSkeleton } from '../components/common/Loading';
import { TripSearchForm } from '../components/trips/TripSearchForm';
import { TripCard } from '../components/trips/TripCard';
import { apiErrorMessage } from '../services/apiClient';
import { tripsApi } from '../services/trips';
import type { RouteDto, TripAvailability } from '../types/api';
import { formatDate, localDate } from '../utils/dates';

type SortMode = 'departure' | 'arrival' | 'fare' | 'duration';
const busTypes = ['AC Seater', 'Non-AC Seater', 'AC Sleeper', 'AC Semi-Sleeper', 'Volvo-style AC Seater'];
function nextTravelDate(value: string) { const day = new Date(`${value}T12:00:00`); day.setDate(day.getDate() + 1); return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`; }

export function SearchPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const routeId = Number(params.get('route_id'));
  const validRouteId = Number.isInteger(routeId) && routeId > 0;
  const origin = params.get('origin') || '';
  const destination = params.get('destination') || '';
  const travelDate = params.get('travel_date') || (validRouteId || (origin && destination) ? localDate(1) : '');
  const [routes, setRoutes] = useState<RouteDto[]>([]);
  const [trips, setTrips] = useState<TripAvailability[]>([]);
  const [routeError, setRouteError] = useState('');
  const [error, setError] = useState('');
  const [loadingRoutes, setLoadingRoutes] = useState(true);
  const [loadingTrips, setLoadingTrips] = useState(false);
  const [availableOnly, setAvailableOnly] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [sort, setSort] = useState<SortMode>('departure');
  const [busType, setBusType] = useState('');
  const [coach, setCoach] = useState('');
  const [departurePeriod, setDeparturePeriod] = useState('');
  const [arrivalPeriod, setArrivalPeriod] = useState('');
  const [minFare, setMinFare] = useState(0);
  const [maxFare, setMaxFare] = useState(0);
  const [operator, setOperator] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const route = routes.find((item) => item.id === routeId);
  const canSearch = Boolean(travelDate) && (validRouteId || Boolean(origin && destination));

  useEffect(() => {
    let active = true;
    tripsApi.routes().then((data) => { if (active) setRoutes(data); })
      .catch((cause: unknown) => { if (active) setRouteError(apiErrorMessage(cause, 'Routes could not be loaded.')); })
      .finally(() => { if (active) setLoadingRoutes(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!canSearch) return;
    document.getElementById('search-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [canSearch, routeId, origin, destination, travelDate]);

  useEffect(() => {
    if (!canSearch) { setTrips([]); return; }
    let active = true;
    setLoadingTrips(true); setError('');
    tripsApi.searchWithAvailability({ ...(validRouteId ? { route_id: routeId } : { origin, destination }), travel_date: travelDate, ...(busType ? { bus_type: busType } : {}) })
      .then((data) => { if (active) setTrips(data); })
      .catch((cause: unknown) => { if (active) setError(apiErrorMessage(cause, 'Trips could not be loaded.')); })
      .finally(() => { if (active) setLoadingTrips(false); });
    return () => { active = false; };
  }, [canSearch, validRouteId, routeId, origin, destination, travelDate, retryKey, busType]);

  const visibleTrips = useMemo(() => trips.filter((item) => {
    const type = (item.trip.bus_type ?? '').toLowerCase();
    const getPeriod = (value?: string | null) => {
      const hour = value ? Number(value.slice(11, 13)) : -1;
      return hour >= 5 && hour < 12 ? 'morning' : hour >= 12 && hour < 17 ? 'afternoon' : hour >= 17 ? 'evening' : 'night';
    };
    const ac = !type.startsWith('non-ac') && (type.includes('ac') || type.includes('volvo'));
    const sleeper = type.includes('sleeper');
    return (!availableOnly || item.availableSeats > 0)
      && (!busType || item.trip.bus_type === busType)
      && (!coach || (coach === 'ac' ? ac : coach === 'non-ac' ? !ac : coach === 'sleeper' ? sleeper : !sleeper))
      && (!departurePeriod || getPeriod(item.trip.departure_at) === departurePeriod)
      && (!arrivalPeriod || getPeriod(item.trip.arrival_at) === arrivalPeriod)
      && (!minFare || (item.trip.fare_inr ?? 0) >= minFare)
      && (!maxFare || (item.trip.fare_inr ?? 0) <= maxFare)
      && (!operator || item.trip.operator_name === operator);
  }).sort((a, b) => sort === 'fare'
    ? (a.trip.fare_inr ?? 0) - (b.trip.fare_inr ?? 0)
    : sort === 'arrival'
      ? (a.trip.arrival_at ?? '').localeCompare(b.trip.arrival_at ?? '')
      : sort === 'duration'
        ? (a.trip.duration_minutes ?? 0) - (b.trip.duration_minutes ?? 0)
        : (a.trip.departure_at ?? '').localeCompare(b.trip.departure_at ?? '')),
  [trips, availableOnly, busType, coach, departurePeriod, arrivalPeriod, minFare, maxFare, operator, sort]);

  const operators = [...new Set(trips.map((item) => item.trip.operator_name).filter((name): name is string => Boolean(name)))].sort();
  const clearFilters = () => { setAvailableOnly(false); setBusType(''); setCoach(''); setDeparturePeriod(''); setArrivalPeriod(''); setMinFare(0); setMaxFare(0); setOperator(''); };

  function search(values: { routeId?: number; origin: string; destination: string; travelDate: string }) {
    setParams({ ...(values.routeId ? { route_id: String(values.routeId) } : {}), origin: values.origin, destination: values.destination, travel_date: values.travelDate });
  }

  return <main className="page-shell page-shell-wide">
    <Link to="/" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-blue"><ArrowLeft size={16} /> Back to home</Link>
    <section className="search-intro-panel mt-5"><p className="page-eyebrow">Trip search</p><h1>Find a better way to get there.</h1><p>Choose your cities and travel date to explore scheduled services.</p></section>
    <div id="trip-search-form" className="search-form-panel">{routeError ? <Alert tone="error">{routeError}</Alert> : loadingRoutes ? <Loading label="Loading routes…" /> : <TripSearchForm routes={routes} initialRouteId={validRouteId ? routeId : undefined} initialOrigin={origin} initialDestination={destination} initialDate={travelDate || localDate(1)} onSearch={search} />}</div>

    {canSearch && <section id="search-results" className="mt-9 scroll-mt-24" aria-live="polite">
      <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
        <aside className="filter-panel h-fit" aria-label="Bus search filters">
          <div className="flex items-center justify-between gap-2 lg:border-b lg:border-line lg:pb-3">
            <button type="button" onClick={() => setFiltersOpen((open) => !open)} aria-expanded={filtersOpen} className="inline-flex flex-1 items-center gap-2 text-left font-semibold text-navy lg:pointer-events-none">
              <SlidersHorizontal size={15} className="text-blue lg:hidden" />
              <span>Filter buses</span>
              <span className="ml-auto text-xs font-medium text-muted lg:hidden">{filtersOpen ? 'Hide' : 'Show'}</span>
            </button>
            <button type="button" onClick={clearFilters} className="shrink-0 text-xs font-semibold text-blue hover:text-blue-700">Clear all</button>
          </div>
          <div className={`${filtersOpen ? 'mt-4 block border-t border-line pt-4' : 'hidden'} space-y-4 lg:mt-4 lg:block lg:border-0 lg:pt-0`}>
            <div><label className="field-label" htmlFor="filter-bus-type">Bus type</label><select id="filter-bus-type" className="field-control min-h-10 py-2 text-xs" value={busType} onChange={(event) => setBusType(event.target.value)}><option value="">All types</option>{busTypes.map((type) => <option key={type}>{type}</option>)}</select></div>
            <div><p className="field-label">Category</p><div className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs text-slate-700">{[['ac','AC'],['non-ac','Non-AC'],['sleeper','Sleeper'],['seater','Seater']].map(([value,label]) => <label key={value} className="flex items-center gap-2"><input type="radio" name="coach-category" checked={coach === value} onChange={() => setCoach(coach === value ? '' : value)} />{label}</label>)}</div></div>
            <div><label className="field-label" htmlFor="filter-departure">Departure time</label><select id="filter-departure" className="field-control min-h-10 py-2 text-xs" value={departurePeriod} onChange={(event) => setDeparturePeriod(event.target.value)}><option value="">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="night">Night</option></select></div>
            <div><label className="field-label" htmlFor="filter-arrival">Arrival time</label><select id="filter-arrival" className="field-control min-h-10 py-2 text-xs" value={arrivalPeriod} onChange={(event) => setArrivalPeriod(event.target.value)}><option value="">Any time</option><option value="morning">Morning</option><option value="afternoon">Afternoon</option><option value="evening">Evening</option><option value="night">Night</option></select></div>
            <div><p className="field-label">Ticket price (INR)</p><div className="grid grid-cols-2 gap-2"><input aria-label="Minimum fare" className="field-control min-h-10 px-2 py-2 text-xs" type="number" min="0" placeholder="Min" value={minFare || ''} onChange={(event) => setMinFare(Number(event.target.value) || 0)} /><input aria-label="Maximum fare" className="field-control min-h-10 px-2 py-2 text-xs" type="number" min={minFare} placeholder="Max" value={maxFare || ''} onChange={(event) => setMaxFare(Number(event.target.value) || 0)} /></div></div>
            {operators.length > 0 && <div><label className="field-label" htmlFor="filter-operator">Operator</label><select id="filter-operator" className="field-control min-h-10 py-2 text-xs" value={operator} onChange={(event) => setOperator(event.target.value)}><option value="">All operators</option>{operators.map((name) => <option key={name}>{name}</option>)}</select></div>}
            <label className="flex items-center gap-2 border-t border-line pt-3 text-xs text-slate-700"><input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} />Available seats only</label>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="results-toolbar mb-4 flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-[.12em] text-blue">Search results</p><h2 className="mt-1 font-display text-xl font-bold text-navy sm:text-2xl">{route ? `${route.origin} to ${route.destination}` : origin && destination ? `${origin} to ${destination}` : 'Available buses'}</h2><p className="mt-1 text-sm text-muted">{formatDate(travelDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} | {loadingTrips ? 'Checking availability...' : `${visibleTrips.length} shown | ${trips.length} buses found`}</p></div><label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600"><ArrowUpDown size={15} className="text-blue" /><span>Sort by</span><select aria-label="Sort buses" className="field-control min-h-10 w-auto py-2 text-xs" value={sort} onChange={(event) => setSort(event.target.value as SortMode)}><option value="departure">Departure</option><option value="arrival">Arrival</option><option value="fare">Price</option><option value="duration">Duration</option></select></label></div>
          {error && <Alert tone="error" className="mb-4">{error} <button type="button" className="ml-1 font-bold underline" onClick={() => setRetryKey((value) => value + 1)}>Try again</button></Alert>}
          {loadingTrips ? <div className="grid gap-3">{[1, 2, 3].map((key) => <TripSkeleton key={key} />)}</div> : error ? null : visibleTrips.length ? <>
            <div className="grid gap-3">{visibleTrips.map((item) => <TripCard key={item.trip.id} item={item} route={routes.find((value) => value.id === item.trip.route_id) ?? (origin && destination ? { id: item.trip.route_id, name: `${origin} to ${destination}`, origin, destination } : undefined)} onChoose={() => navigate(`/booking/${item.trip.id}`)} />)}</div>
            <p className="mt-4 rounded-md border border-line bg-white px-4 py-3 text-xs leading-5 text-muted">Schedules, operators and fares are simulated demonstration inventory. Seat availability is checked again when booking.</p>
          </> : <div className="rounded-lg border border-dashed border-line bg-white px-5 py-12 text-center"><span className="mx-auto grid size-11 place-items-center rounded-full bg-canvas text-muted"><SearchX size={20} /></span><h3 className="mt-4 font-display text-lg font-bold text-navy">{trips.length ? 'No buses match these filters' : 'No buses on this route and date'}</h3><p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">{trips.length ? 'Clear a filter to see more available services.' : 'Try another travel date or choose a different city pair.'}</p><div className="mt-5 flex flex-wrap justify-center gap-3">{trips.length ? <button type="button" onClick={clearFilters} className="inline-flex min-h-10 items-center rounded-md bg-blue px-4 text-sm font-semibold text-white hover:bg-blue-700">Clear filters</button> : <button type="button" onClick={() => search({ ...(route ? { routeId: route.id } : {}), origin: origin || route?.origin || '', destination: destination || route?.destination || '', travelDate: nextTravelDate(travelDate) })} className="inline-flex min-h-10 items-center rounded-md bg-blue px-4 text-sm font-semibold text-white hover:bg-blue-700">Search next day</button>}<a href="#trip-search-form" className="inline-flex min-h-10 items-center rounded-md border border-line px-4 text-sm font-semibold text-navy hover:bg-canvas">Change route</a></div></div>}
        </div>
      </div>
    </section>}
  </main>;
}
