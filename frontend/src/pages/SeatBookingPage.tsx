import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowLeft, ArrowRight, Armchair, BusFront, CalendarDays, Check, LoaderCircle, MapPin, RotateCw, ShieldCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { z } from 'zod';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { Loading } from '../components/common/Loading';
import { apiErrorMessage } from '../services/apiClient';
import { bookingsApi } from '../services/bookings';
import { tripsApi } from '../services/trips';
import type { RouteDto, SeatDto, StopDto, TripDto } from '../types/api';
import { formatDate, localDate } from '../utils/dates';
import { useAuth } from '../contexts/AuthContext';
import { accountsApi } from '../services/accounts';
import type { SavedPassengerDto } from '../types/api';

const passengerSchema = z.object({
  passengers: z.array(z.object({
    seat_id: z.number(),
    name: z.string().trim().min(2, 'Enter a name with at least 2 characters.').max(100, 'Name must be 100 characters or fewer.'),
    age: z.string().regex(/^(?:[1-9]|[1-9]\d|1[01]\d|120)$/, 'Enter an age from 1 to 120.'),
    gender: z.string().min(1, 'Choose an option.'),
    email: z.string().trim().email('Enter a valid email address.'),
    phone: z.string().regex(/^\d{10,15}$/, 'Enter 10 to 15 digits, with no spaces or symbols.'),
  })).min(1).max(6),
  boarding_stop_id: z.string().min(1, 'Choose where you will board.'),
  drop_stop_id: z.string().min(1, 'Choose where you will get off.'),
});
type PassengerFields = z.infer<typeof passengerSchema>;

export function SeatBookingPage() {
  const { account } = useAuth();
  const { tripId: rawId } = useParams();
  const tripId = Number(rawId);
  const navigate = useNavigate();
  const [trip, setTrip] = useState<TripDto>();
  const [route, setRoute] = useState<RouteDto>();
  const [stops, setStops] = useState<StopDto[]>([]);
  const [seats, setSeats] = useState<SeatDto[]>([]);
  const [savedPassengers, setSavedPassengers] = useState<SavedPassengerDto[]>([]);
  const [selectedSeats, setSelectedSeats] = useState<SeatDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } = useForm<PassengerFields>({
    resolver: zodResolver(passengerSchema),
    defaultValues: { passengers: [], boarding_stop_id: '', drop_stop_id: '' },
  });
  const boardingId = watch('boarding_stop_id');
  const dropId = watch('drop_stop_id');
  const boardingSequence = stops.find((stop) => String(stop.id) === boardingId)?.sequence ?? -Infinity;
  const eligibleDropStops = stops.filter((stop) => stop.sequence > boardingSequence);
  const boardingRegistration = register('boarding_stop_id');

  useEffect(() => {
    if (!account) { setSavedPassengers([]); return; }
    let active = true;
    accountsApi.passengers().then((items) => { if (active) setSavedPassengers(items); }).catch(() => { if (active) setSavedPassengers([]); });
    return () => { active = false; };
  }, [account?.id]);

  async function loadSeatAvailability(id = tripId) {
    setRefreshing(true);
    try {
      const result = await tripsApi.seats(id);
      setSeats(result);
      const retained = selectedSeats.filter((choice) => result.some((seat) => seat.id === choice.id && seat.available));
      setSelectedSeats(retained);
      const passengers = watch('passengers');
      setValue('passengers', retained.map((choice) => passengers.find((passenger) => passenger.seat_id === choice.id) ?? { seat_id: choice.id, name: '', age: '', gender: '', email: '', phone: '' }), { shouldValidate: false });
    } catch (cause) {
      setSubmitError(apiErrorMessage(cause, 'Seat availability could not be refreshed.'));
    } finally { setRefreshing(false); }
  }

  useEffect(() => {
    let active = true;
    if (!Number.isInteger(tripId) || tripId < 1) { setLoadError('This trip link is not valid.'); setLoading(false); return; }
    Promise.all([tripsApi.trip(tripId), tripsApi.routes(), tripsApi.seats(tripId)])
      .then(async ([currentTrip, routes, currentSeats]) => {
        if (currentTrip.active === false) throw new Error('This service is no longer active. Search again for another trip.');
        if (currentTrip.travel_date < localDate()) throw new Error('This trip has already departed. Search again for an upcoming service.');
        const currentRoute = routes.find((item) => item.id === currentTrip.route_id);
        if (!currentRoute) throw new Error('The route for this trip could not be loaded.');
        const routeStops = await tripsApi.stops(currentRoute.id);
        if (!active) return;
        setTrip(currentTrip); setRoute(currentRoute); setStops(routeStops); setSeats(currentSeats);
        if (routeStops.length > 1) {
          setValue('boarding_stop_id', String(routeStops[0].id));
          setValue('drop_stop_id', String(routeStops[routeStops.length - 1].id));
        }
      })
      .catch((cause: unknown) => { if (active) setLoadError(apiErrorMessage(cause, 'Trip details could not be loaded.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tripId, setValue]);

  async function refreshAvailability() {
    if (!trip) return;
    setSubmitError('');
    await loadSeatAvailability(trip.id);
  }

  async function reserve(values: PassengerFields) {
    setSubmitError('');
    if (!trip || !selectedSeats.length) { setSubmitError('Choose at least one available seat to continue.'); return; }
    try {
      const currentSeats = await tripsApi.seats(trip.id);
      setSeats(currentSeats);
      if (!selectedSeats.every((choice) => currentSeats.some((seat) => seat.id === choice.id && seat.available))) {
        const retained = selectedSeats.filter((choice) => currentSeats.some((seat) => seat.id === choice.id && seat.available));
        setSelectedSeats(retained);
        const passengers = watch('passengers');
        setValue('passengers', retained.map((choice) => passengers.find((passenger) => passenger.seat_id === choice.id) ?? { seat_id: choice.id, name: '', age: '', gender: '', email: '', phone: '' }), { shouldValidate: false });
        setSubmitError('One or more seats are no longer available. Review your selection and try again.');
        return;
      }
      const booking = await bookingsApi.create({
        trip_id: trip.id,
        seat_ids: selectedSeats.map((seat) => seat.id),
        passenger_name: values.passengers[0].name.trim(),
        passenger_email: values.passengers[0].email.trim(),
        passenger_phone: values.passengers[0].phone,
        passengers: values.passengers.map(({ name, age, gender, email, phone }) => ({ name: name.trim(), age: Number(age), gender, email: email.trim(), phone })),
        boarding_stop_id: Number(values.boarding_stop_id),
        drop_stop_id: Number(values.drop_stop_id),
      });
      sessionStorage.setItem(`auvora-booking-contact:${booking.pnr}`, values.passengers[0].email.trim());
      navigate(`/confirmation/${encodeURIComponent(booking.pnr)}`);
    } catch (cause) {
      const message = apiErrorMessage(cause, 'The booking could not be completed.');
      setSubmitError(message);
      if (message.toLowerCase().includes('seat') || message.toLowerCase().includes('booked')) {
        await loadSeatAvailability(trip.id);
      }
    }
  }

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8"><Loading label="Loading trip and seat availability…" /></div>;
  if (loadError || !trip || !route) return <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6"><Alert tone="error">{loadError || 'Trip unavailable.'}<div className="mt-3"><Link className="font-semibold underline" to="/search">Return to trip search</Link></div></Alert></div>;
  const availableSeats = seats.filter((seat) => seat.available).length;
  const totalFare = (trip.fare_inr ?? 0) * selectedSeats.length;
  const decks = [...new Set(seats.map((seat) => seat.deck || 'lower'))];

  return <main className="page-shell page-shell-wide">
    <Link to="/search" className="inline-flex items-center gap-2 text-sm font-semibold text-muted hover:text-blue"><ArrowLeft size={16} /> Back to results</Link>
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.15fr_.85fr]">
      <section className="seat-layout-panel overflow-hidden">
        <div className="ticket-head px-5 py-5 text-white sm:px-7"><p className="text-[10px] font-bold uppercase tracking-[.16em] text-peach">Step 1 · Select a seat</p><h1 className="mt-2 font-display text-2xl font-bold">Choose your seat</h1><p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-white/80"><span className="inline-flex items-center gap-1.5"><MapPin size={15} />{route.origin} → {route.destination}</span><span className="inline-flex items-center gap-1.5"><CalendarDays size={15} />{formatDate(trip.travel_date, { weekday: 'long', month: 'long', day: 'numeric' })}</span></p><p className="mt-1 text-xs text-white/65">{trip.operator_name || trip.bus_name} · {trip.bus_type}</p>{trip.demo_label && <p className="mt-1 text-xs text-white/80">{trip.demo_label}</p>}</div>
        <div className="p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold text-navy">Seat availability</h2><p className="mt-1 text-xs text-muted">{availableSeats} of {seats.length} seats available · checked live</p></div><Button type="button" variant="secondary" size="small" onClick={refreshAvailability} disabled={refreshing}>{refreshing ? <LoaderCircle size={15} className="animate-spin" /> : <RotateCw size={15} />} Refresh</Button></div>
          <div className="mb-4 flex flex-wrap gap-4 text-xs text-slate-600"><span className="inline-flex items-center gap-2"><i className="size-3 rounded border border-slate-300 bg-white" />Available</span><span className="inline-flex items-center gap-2"><i className="size-3 rounded bg-blue" />Selected</span><span className="inline-flex items-center gap-2"><i className="size-3 rounded bg-slate-200" />Booked</span></div>
          {seats.length ? <div className="max-w-xl space-y-5" aria-label="Bus seat layout">{decks.map((deck) => <section key={deck} aria-label={`${deck} deck`}><h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">{deck} deck</h3>{deck === 'lower' && <div className="mb-3 flex justify-end"><span className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600"><BusFront size={16} />Driver · front of bus</span></div>}<div className="grid grid-cols-4 gap-3" role="group" aria-label={`${deck} deck seats`}>{seats.filter((seat) => (seat.deck || 'lower') === deck).map((seat) => {
            const active = selectedSeats.some((selected) => selected.id === seat.id);
            const toggle = () => {
              setSubmitError('');
              const next = active ? selectedSeats.filter((item) => item.id !== seat.id) : selectedSeats.length < 6 ? [...selectedSeats, seat] : selectedSeats;
              setSelectedSeats(next);
              const existing = watch('passengers');
              setValue('passengers', next.map((choice) => existing.find((passenger) => passenger.seat_id === choice.id) ?? { seat_id: choice.id, name: '', age: '', gender: '', email: account?.email ?? '', phone: account?.phone ?? '' }), { shouldValidate: false });
            };
            return <button type="button" key={seat.id} aria-label={`Seat ${seat.seat_number}${seat.available ? active ? ', selected' : ', available' : ', booked'}`} aria-pressed={active} disabled={!seat.available || isSubmitting} onClick={toggle} className={`flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl border text-sm font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue/20 ${!seat.available ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400' : active ? 'border-blue bg-blue text-white shadow-md' : 'border-line bg-white text-navy hover:border-blue/60 hover:bg-sky/50'}`}><Armchair size={18} /><span>{seat.seat_number}</span></button>;
          })}</div></section>)}</div> : <Alert tone="info">No seats are listed for this trip.</Alert>}
          {selectedSeats.length > 0 && <div className="mt-5 flex items-center gap-2 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-900"><Check size={17} /> Seats {selectedSeats.map((seat) => seat.seat_number).join(', ')} selected · maximum 6</div>}
          {submitError && <Alert tone="error" className="mt-5">{submitError}</Alert>}
        </div>
      </section>

      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        <div className="passenger-panel p-5 sm:p-6">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-blue">Step 2 · Traveller</p><h2 className="mt-2 font-display text-xl font-bold text-navy">Passenger details</h2><p className="mt-1 text-sm text-muted">Enter traveller details for each selected seat. This is a demo reservation; no payment is processed.</p>
          <form className="mt-6 space-y-4" onSubmit={handleSubmit(reserve)} noValidate>
            {selectedSeats.map((seat, index) => <fieldset key={seat.id} className="space-y-3 rounded-xl border border-line p-4"><legend className="px-1 text-sm font-bold text-navy">Passenger {index + 1} &middot; Seat {seat.seat_number}</legend>
              {savedPassengers.length > 0 && <div><label className="field-label" htmlFor={`saved-passenger-${index}`}>Choose a saved passenger</label><select id={`saved-passenger-${index}`} className="field-control" defaultValue="" onChange={(event) => { const saved = savedPassengers.find((item) => String(item.id) === event.target.value); if (saved) { setValue(`passengers.${index}.name`, saved.name, { shouldValidate: true }); setValue(`passengers.${index}.age`, String(saved.age), { shouldValidate: true }); setValue(`passengers.${index}.gender`, saved.gender, { shouldValidate: true }); } }}><option value="">Enter details manually</option>{savedPassengers.map((saved) => <option key={saved.id} value={saved.id}>{saved.name} · {saved.label}</option>)}</select></div>}
              <div><label className="field-label" htmlFor={`passenger-${index}-name`}>Full name</label><input id={`passenger-${index}-name`} autoComplete={index === 0 ? 'name' : 'off'} maxLength={100} className="field-control" placeholder="Passenger name" {...register(`passengers.${index}.name`)} />{errors.passengers?.[index]?.name && <p className="field-error">{errors.passengers[index]?.name?.message}</p>}</div>
              <div className="grid gap-3 sm:grid-cols-2"><div><label className="field-label" htmlFor={`passenger-${index}-age`}>Age</label><input id={`passenger-${index}-age`} type="number" min="1" max="120" className="field-control" {...register(`passengers.${index}.age`)} />{errors.passengers?.[index]?.age && <p className="field-error">{errors.passengers[index]?.age?.message}</p>}</div><div><label className="field-label" htmlFor={`passenger-${index}-gender`}>Gender</label><select id={`passenger-${index}-gender`} className="field-control" {...register(`passengers.${index}.gender`)}><option value="">Choose</option><option value="Female">Female</option><option value="Male">Male</option><option value="Non-binary">Non-binary</option><option value="Prefer not to say">Prefer not to say</option></select>{errors.passengers?.[index]?.gender && <p className="field-error">{errors.passengers[index]?.gender?.message}</p>}</div></div>
              <div><label className="field-label" htmlFor={`passenger-${index}-email`}>Email address</label><input id={`passenger-${index}-email`} type="email" autoComplete={index === 0 ? 'email' : 'off'} className="field-control" placeholder="name@example.com" {...register(`passengers.${index}.email`)} />{errors.passengers?.[index]?.email && <p className="field-error">{errors.passengers[index]?.email?.message}</p>}</div>
              <div><label className="field-label" htmlFor={`passenger-${index}-phone`}>Contact number</label><input id={`passenger-${index}-phone`} type="tel" inputMode="numeric" maxLength={15} className="field-control" placeholder="10 to 15 digits" {...register(`passengers.${index}.phone`)} />{errors.passengers?.[index]?.phone && <p className="field-error">{errors.passengers[index]?.phone?.message}</p>}</div>
            </fieldset>)}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div><label className="field-label" htmlFor="boarding-stop">Board at</label><select id="boarding-stop" className="field-control" {...boardingRegistration} onChange={(event) => { boardingRegistration.onChange(event); const nextSequence = stops.find((stop) => String(stop.id) === event.target.value)?.sequence ?? -Infinity; if (dropId && !stops.some((stop) => String(stop.id) === dropId && stop.sequence > nextSequence)) setValue('drop_stop_id', '', { shouldValidate: true }); }}><option value="">Choose boarding stop</option>{stops.filter((stop) => stops.some((next) => next.sequence > stop.sequence)).map((stop) => <option value={stop.id} key={stop.id}>{stop.name}</option>)}</select>{errors.boarding_stop_id && <p className="field-error">{errors.boarding_stop_id.message}</p>}</div>
              <div><label className="field-label" htmlFor="drop-stop">Get off at</label><select id="drop-stop" className="field-control" {...register('drop_stop_id')}><option value="">Choose drop stop</option>{eligibleDropStops.map((stop) => <option value={stop.id} key={stop.id}>{stop.name}</option>)}</select>{errors.drop_stop_id && <p className="field-error">{errors.drop_stop_id.message}</p>}</div>
            </div>
            <div className="rounded-xl bg-canvas p-4 text-xs text-muted"><div className="flex items-center gap-2 font-semibold text-navy"><ShieldCheck size={15} className="text-success" />Booking details</div><p className="mt-2">{route.origin} → {route.destination} · {formatDate(trip.travel_date)}</p><p className="mt-1">{selectedSeats.length ? `${selectedSeats.length} seat(s): ${selectedSeats.map((seat) => seat.seat_number).join(', ')}` : 'Select seats to continue'}</p><p className="mt-1">{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(trip.fare_inr ?? 0)} × {selectedSeats.length} = <strong className="text-navy">{new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(totalFare)}</strong></p></div>
            <Button type="submit" disabled={isSubmitting || !selectedSeats.length || seats.length === 0} className="w-full">{isSubmitting ? <><LoaderCircle size={17} className="animate-spin" /> Confirming…</> : <>Confirm booking <ArrowRight size={16} /></>}</Button>
            <p className="text-center text-[11px] text-muted">Your seat is reserved only after the booking service confirms it.</p>
          </form>
        </div>
      </aside>
    </div>
  </main>;
}
