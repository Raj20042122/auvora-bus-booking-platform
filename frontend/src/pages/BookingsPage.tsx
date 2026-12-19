import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Armchair, BusFront, CalendarDays, Check, ChevronDown, CircleHelp, CircleX, Copy, Download, MapPin, Search, TicketCheck, UsersRound, Wallet } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Alert } from '../components/common/Alert';
import { Button } from '../components/common/Button';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Loading } from '../components/common/Loading';
import { BookingSummaryCard } from '../components/booking/BookingSummaryCard';
import { useAuth } from '../contexts/AuthContext';
import { accountsApi } from '../services/accounts';
import { apiErrorMessage } from '../services/apiClient';
import { bookingsApi } from '../services/bookings';
import type { AccountBookingDto, BookingSummary } from '../types/api';
import { formatDate } from '../utils/dates';

const lookupSchema = z.object({
  pnr: z.string().trim().min(4, 'Enter your booking reference.').max(30, 'Booking reference is too long.'),
  contact: z.string().trim().min(5, 'Enter the email or phone used for the booking.'),
});
type LookupFields = z.infer<typeof lookupSchema>;
type BookingFilter = 'all' | 'upcoming' | 'completed' | 'cancelled';
type CancelTarget = { kind: 'account'; booking: AccountBookingDto } | { kind: 'guest' };

const filters: { id: BookingFilter; label: string }[] = [
  { id: 'all', label: 'All bookings' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

function currency(value?: number | null) {
  return value == null ? 'Fare unavailable' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

function timeLabel(value: string | null) {
  if (!value) return 'Time unavailable';
  const time = value.replace(' ', 'T');
  const date = new Date(time.length === 16 ? `${time}:00` : time);
  return Number.isNaN(date.getTime()) ? 'Time unavailable' : date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function canCancel(booking: Pick<AccountBookingDto, 'status' | 'travel_date' | 'departure_at'>) {
  if (booking.status.toUpperCase() !== 'CONFIRMED') return false;
  const departure = booking.departure_at ? new Date(booking.departure_at.replace(' ', 'T')) : new Date(`${booking.travel_date}T23:59:00`);
  return !Number.isNaN(departure.getTime()) && departure > new Date();
}

function AccountBookingCard({ booking, onCancel, onDownload, downloading }: {
  booking: AccountBookingDto;
  onCancel: (booking: AccountBookingDto) => void;
  onDownload: (pnr: string) => void;
  downloading: boolean;
}) {
  const passengers = booking.passengers ?? [];
  const confirmed = booking.status.toUpperCase() === 'CONFIRMED';
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  async function copyReference() {
    try {
      await navigator.clipboard.writeText(booking.pnr);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('error');
    }
  }
  return <article className="my-booking-card">
    <div className="my-booking-card-brand" aria-hidden="true">
      <img src="/images/auvora-mark.svg" alt="" />
      <span><strong>AUVORA</strong><small>YOUR JOURNEY, YOUR WAY.</small></span>
    </div>
    <div className="my-booking-card-body">
      <div className="my-booking-card-top">
        <div className="my-booking-reference">
          <div><p className="my-booking-pnr-label">Booking reference</p><p className="my-booking-pnr">{booking.pnr}</p></div>
          <button type="button" className="my-booking-copy" aria-label="Copy booking reference" onClick={() => void copyReference()}>{copyStatus === 'copied' ? <Check size={16} /> : <Copy size={16} />}</button>
          <span className="sr-only" role="status">{copyStatus === 'copied' ? 'Reference copied' : copyStatus === 'error' ? 'Could not copy reference' : ''}</span>
        </div>
        <span className={`booking-status ${confirmed ? 'booking-status-confirmed' : 'booking-status-cancelled'}`}><TicketCheck size={14} />{booking.status}</span>
      </div>
      <div className="my-booking-route">
        <div className="my-booking-stop"><span className="my-booking-icon"><MapPin size={20} /></span><div><p className="my-booking-location">{booking.origin}</p><p className="my-booking-time">{timeLabel(booking.departure_at)}</p></div></div>
        <span className="my-booking-route-line" aria-hidden="true"><BusFront size={18} /></span>
        <div className="my-booking-stop my-booking-stop-end"><span className="my-booking-icon"><MapPin size={20} /></span><div><p className="my-booking-location">{booking.destination}</p><p className="my-booking-time">{timeLabel(booking.arrival_at)}</p></div></div>
      </div>
      <div className="my-booking-meta">
        <span><CalendarDays size={15} />{formatDate(booking.travel_date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</span>
        <span><BusFront size={15} />{booking.operator_name || booking.bus_name}</span>
        <span><Armchair size={15} />Seat{booking.seat_numbers.length === 1 ? '' : 's'} {booking.seat_numbers.join(', ') || 'Details unavailable'}</span>
      </div>
      <div className="my-booking-detail-row">
        <div><p className="my-booking-detail-label">Bus service</p><div className="my-booking-detail-content"><span className="my-booking-icon"><BusFront size={18} /></span><p className="my-booking-detail-value">{booking.bus_name} · {booking.bus_type}</p></div></div>
        <div><p className="my-booking-detail-label">Passengers</p><div className="my-booking-detail-content"><span className="my-booking-icon"><UsersRound size={18} /></span><p className="my-booking-detail-value">{passengers.map((person) => person.name).filter(Boolean).join(', ') || booking.passenger_name}</p></div></div>
        <div><p className="my-booking-detail-label">Total fare</p><div className="my-booking-detail-content"><span className="my-booking-icon"><Wallet size={18} /></span><p className="my-booking-fare">{currency(booking.total_fare_inr)}</p></div></div>
      </div>
      {passengers.length > 0 && <details className="my-booking-passengers"><summary><UsersRound size={17} /> Passenger details <span>{passengers.length}</span><ChevronDown className="my-booking-expand" size={17} /></summary><div className="my-booking-passenger-list">{passengers.map((person, index) => <div key={`${person.seat_id ?? index}-${person.name}`}><strong>{person.name}</strong><span>Seat {person.seat_number || booking.seat_numbers[index] || '—'}{person.age != null ? ` · ${person.age} years` : ''}{person.gender ? ` · ${person.gender}` : ''}</span><span>{person.email} · {person.phone}</span></div>)}</div></details>}
      <div className="my-booking-actions">
        <Link to={`/confirmation/${encodeURIComponent(booking.pnr)}`} className="my-booking-ticket-link"><TicketCheck size={15} /> View e-ticket</Link>
        {confirmed && <button type="button" disabled={downloading} onClick={() => onDownload(booking.pnr)} className="my-booking-secondary-action"><Download size={15} /> {downloading ? 'Preparing PDF…' : 'Download PDF ticket'}</button>}
        {canCancel(booking) && <button type="button" onClick={() => onCancel(booking)} className="my-booking-cancel-action"><CircleX size={15} /> Cancel booking</button>}
      </div>
    </div>
  </article>;
}

export function BookingsPage() {
  const { account, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [history, setHistory] = useState<Record<BookingFilter, AccountBookingDto[]>>({ all: [], upcoming: [], completed: [], cancelled: [] });
  const [filter, setFilter] = useState<BookingFilter>('all');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyNotice, setHistoryNotice] = useState('');
  const [downloadPnr, setDownloadPnr] = useState<string>();
  const [visibleCount, setVisibleCount] = useState(8);
  const [claimPnr, setClaimPnr] = useState('');
  const [claimContact, setClaimContact] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [lookupSummary, setLookupSummary] = useState<BookingSummary>();
  const [lookupContact, setLookupContact] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupNotice, setLookupNotice] = useState('');
  const [cancelTarget, setCancelTarget] = useState<CancelTarget>();
  const [cancelBusy, setCancelBusy] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<LookupFields>({ resolver: zodResolver(lookupSchema), defaultValues: { pnr: '', contact: '' } });

  async function refreshHistory() {
    if (!account) return;
    setHistoryLoading(true); setHistoryError('');
    try {
      const [all, upcoming, completed, cancelled] = await Promise.all([
        accountsApi.bookings('all'), accountsApi.bookings('upcoming'), accountsApi.bookings('completed'), accountsApi.bookings('cancelled'),
      ]);
      setHistory({ all, upcoming, completed, cancelled });
    } catch (cause) { setHistoryError(apiErrorMessage(cause, 'Your bookings could not be loaded.')); }
    finally { setHistoryLoading(false); }
  }

  useEffect(() => {
    if (!account) { setHistory({ all: [], upcoming: [], completed: [], cancelled: [] }); return; }
    void refreshHistory();
  }, [account?.id]);

  const currentBookings = history[filter];
  const visibleBookings = useMemo(() => currentBookings.slice(0, visibleCount), [currentBookings, visibleCount]);

  async function lookupBooking(values: LookupFields) {
    setLookupBusy(true); setLookupError(''); setLookupNotice(''); setLookupSummary(undefined);
    const pnr = values.pnr.trim().toUpperCase();
    const contact = values.contact.trim();
    try {
      const result = await bookingsApi.summary(pnr, contact);
      setLookupSummary(result); setLookupContact(contact); setLookupNotice('Booking details verified.');
    } catch (cause) { setLookupError(apiErrorMessage(cause, 'The booking could not be retrieved. Check the PNR and booking contact.')); }
    finally { setLookupBusy(false); }
  }

  async function claimBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (claimPnr.trim().length < 4 || claimContact.trim().length < 5) { setHistoryError('Enter a valid PNR and the booking email or phone.'); return; }
    setClaimBusy(true); setHistoryError(''); setHistoryNotice('');
    try {
      await accountsApi.claimBooking(claimPnr.trim().toUpperCase(), claimContact.trim());
      setClaimPnr(''); setClaimContact(''); await refreshHistory(); setHistoryNotice('The verified booking is now linked to your account.');
    } catch (cause) { setHistoryError(apiErrorMessage(cause, 'Booking could not be linked. Check the PNR and booking contact.')); }
    finally { setClaimBusy(false); }
  }

  function openTicket(pnr: string, contact?: string, print = false) {
    if (contact) sessionStorage.setItem(`auvora-booking-contact:${pnr}`, contact);
    navigate(`/confirmation/${encodeURIComponent(pnr)}${print ? '?print=1' : ''}`);
  }

  async function downloadBooking(pnr: string) {
    setDownloadPnr(pnr); setHistoryError('');
    try {
      const summary = await bookingsApi.summary(pnr);
      const { downloadTicket } = await import('../utils/downloadTicket');
      await downloadTicket(summary);
    } catch (cause) {
      setHistoryError(apiErrorMessage(cause, 'The PDF ticket could not be downloaded.'));
    } finally { setDownloadPnr(undefined); }
  }

  async function confirmCancellation() {
    if (!cancelTarget) return;
    setCancelBusy(true); setHistoryError(''); setLookupError(''); setHistoryNotice(''); setLookupNotice('');
    try {
      if (cancelTarget.kind === 'account') {
        await accountsApi.cancelBooking(cancelTarget.booking.pnr);
        await refreshHistory();
        setHistoryNotice('The booking service confirmed that this reservation is cancelled. No refund is processed by the current service.');
      } else if (lookupSummary) {
        const booking = await bookingsApi.cancel(lookupSummary.booking.pnr, lookupContact);
        setLookupSummary({ ...lookupSummary, booking });
        setLookupNotice('The booking service confirmed cancellation. No refund is processed by the current service.');
      }
    } catch (cause) {
      const message = apiErrorMessage(cause, 'Cancellation could not be completed.');
      if (cancelTarget.kind === 'account') setHistoryError(message); else setLookupError(message);
    } finally { setCancelBusy(false); setCancelTarget(undefined); }
  }

  const counts = history;
  const total = counts.all.length;
  const guestCanCancel = lookupSummary?.booking.status.toUpperCase() === 'CONFIRMED' && canCancel({
    status: lookupSummary.booking.status,
    travel_date: lookupSummary.trip?.travel_date ?? '',
    departure_at: lookupSummary.trip?.departure_at ?? null,
  });

  if (authLoading) return <main className="page-shell"><Loading label="Checking your account…" /></main>;

  return <main className="page-shell page-shell-wide my-bookings-page">
    <section className="my-bookings-heading"><div><p className="page-eyebrow page-eyebrow-light">My Bookings</p><h1>All your journeys, together in one place.</h1></div><Link to="/" className="my-bookings-new-trip"><span>Plan a new trip</span><ArrowRight size={17} /></Link></section>

    {account ? <>
      <section className="booking-overview" aria-label="Booking summary">
        {[{ label: 'All bookings', value: counts.all.length, key: 'all' as const }, { label: 'Upcoming', value: counts.upcoming.length, key: 'upcoming' as const }, { label: 'Completed', value: counts.completed.length, key: 'completed' as const }, { label: 'Cancelled', value: counts.cancelled.length, key: 'cancelled' as const }].map((item) => <button type="button" key={item.key} onClick={() => { setFilter(item.key); setVisibleCount(8); }} className={`booking-overview-item ${filter === item.key ? 'booking-overview-active' : ''}`}><span>{item.label}</span><strong>{item.value}</strong></button>)}
      </section>
      <section className="my-bookings-section" aria-labelledby="history-title">
        <div className="my-bookings-section-heading"><div><p className="page-eyebrow">Passenger account</p><h2 id="history-title">Your reservations</h2><p>{total ? `${total} reservation${total === 1 ? '' : 's'} linked to ${account.email}` : 'Bookings from this account appear here.'}</p></div><span className="my-bookings-secure"><Check size={15} /> Private to your account</span></div>
        {historyError && <Alert tone="error" className="mb-4">{historyError}</Alert>}
        {historyNotice && <Alert tone="success" className="mb-4">{historyNotice}</Alert>}
        <div className="booking-filter-tabs" role="tablist" aria-label="Filter bookings">{filters.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} onClick={() => { setFilter(item.id); setVisibleCount(8); }} className={filter === item.id ? 'booking-filter-active' : ''}>{item.label}<span>{counts[item.id].length}</span></button>)}</div>
        {historyLoading ? <div className="booking-state-card"><Loading label="Loading your bookings…" /></div> : currentBookings.length ? <div className="my-bookings-list">{visibleBookings.map((booking) => <AccountBookingCard key={booking.pnr} booking={booking} onCancel={(item) => setCancelTarget({ kind: 'account', booking: item })} onDownload={(pnr) => void downloadBooking(pnr)} downloading={downloadPnr === booking.pnr} />)}{currentBookings.length > visibleCount && <button type="button" className="show-more-bookings" onClick={() => setVisibleCount((count) => count + 8)}>Show more bookings <ArrowRight size={15} /></button>}</div> : <div className="booking-state-card"><span className="booking-state-icon"><TicketCheck size={22} /></span><h3>{filter === 'all' ? 'No bookings yet' : `No ${filter} bookings`}</h3><p>{filter === 'all' ? 'When you book a bus, its ticket and trip details will appear here.' : `Your ${filter} journeys will appear here when available.`}</p><Link to="/" className="my-bookings-new-trip"><span>Find a bus</span><ArrowRight size={16} /></Link></div>}
      </section>
      <details className="booking-tools"><summary>Link a guest booking to your account</summary><div className="booking-tools-content"><section className="claim-booking-panel"><div><p className="page-eyebrow">Guest reservation</p><h2>Link a booking to your account</h2><p>Use the PNR and the email or phone number provided when booking. The booking service verifies those details before linking.</p></div><form className="claim-booking-form" onSubmit={claimBooking}><div><label className="field-label" htmlFor="claim-pnr">Booking reference (PNR)</label><input id="claim-pnr" required minLength={4} maxLength={30} autoComplete="off" className="field-control uppercase" placeholder="e.g. BUS-AB12CD34EF" value={claimPnr} onChange={(event) => setClaimPnr(event.target.value.toUpperCase())} /></div><div><label className="field-label" htmlFor="claim-contact">Booking email or phone</label><input id="claim-contact" required minLength={5} maxLength={150} autoComplete="email" className="field-control" placeholder="Email address or phone" value={claimContact} onChange={(event) => setClaimContact(event.target.value)} /></div><Button disabled={claimBusy}>{claimBusy ? 'Linking…' : 'Link booking'}</Button></form></section></div></details>
    </> : <section className="guest-welcome-panel"><div className="guest-welcome-copy"><span className="booking-state-icon"><CircleHelp size={22} /></span><h2>Looking for a reservation?</h2><p>Enter the PNR and the email address or phone number used when booking. We’ll verify those details before showing ticket information.</p><Link to="/sign-in" className="guest-signin-link">Sign in to see account bookings <ArrowRight size={15} /></Link></div></section>}

    <details className="booking-tools">
      <summary>Retrieve a guest booking with PNR</summary>
      <section className="guest-lookup-panel booking-tools-content" aria-labelledby="find-booking-title">
      <div className="guest-lookup-heading"><span className="guest-lookup-icon"><Search size={18} /></span><div><p className="page-eyebrow">Guest booking</p><h2 id="find-booking-title">Find a booking</h2><p>Retrieve a ticket using its PNR and verified booking contact.</p></div></div>
      <form className="guest-lookup-form" onSubmit={handleSubmit(lookupBooking)} noValidate>
        <div><label className="field-label" htmlFor="booking-pnr">Booking reference (PNR)</label><input id="booking-pnr" autoComplete="off" placeholder="e.g. BUS-AB12CD34EF" className="field-control uppercase" {...register('pnr')} />{errors.pnr && <p className="field-error">{errors.pnr.message}</p>}</div>
        <div><label className="field-label" htmlFor="booking-contact">Booking email or phone</label><input id="booking-contact" autoComplete="email" placeholder="name@example.com or phone number" className="field-control" {...register('contact')} />{errors.contact && <p className="field-error">{errors.contact.message}</p>}</div>
        <Button type="submit" disabled={lookupBusy}>{lookupBusy ? 'Searching…' : <><Search size={16} /> Retrieve booking</>}</Button>
      </form>
      {lookupError && <Alert tone="error" className="mt-4">{lookupError}</Alert>}
      {lookupNotice && <Alert tone="success" className="mt-4">{lookupNotice}</Alert>}
      {lookupBusy && <div className="mt-5"><Loading label="Verifying and retrieving booking…" /></div>}
      {lookupSummary && !lookupBusy && <div className="guest-lookup-result"><BookingSummaryCard summary={lookupSummary} /><div className="guest-result-actions"><Button variant="secondary" onClick={() => openTicket(lookupSummary.booking.pnr, lookupContact)}><TicketCheck size={15} /> View e-ticket</Button><Button variant="secondary" onClick={() => openTicket(lookupSummary.booking.pnr, lookupContact, true)}><Download size={15} /> Print / save PDF</Button>{guestCanCancel && <Button variant="danger" onClick={() => setCancelTarget({ kind: 'guest' })}>Cancel booking</Button>}</div>{lookupSummary.booking.status.toUpperCase() === 'CANCELLED' && <p className="mt-3 text-sm font-medium text-muted">This booking is cancelled. Refund processing is not available through the current booking service.</p>}</div>}
      <p className="guest-lookup-privacy"><CircleHelp size={14} /> Your booking information is shown only after the booking service verifies the PNR and contact details.</p>
      </section>
    </details>

    {cancelTarget && <ConfirmDialog title="Cancel this booking?" description="The booking service will apply its cancellation rules and update the reservation status. The current service does not process refunds." confirmLabel="Cancel booking" busy={cancelBusy} onConfirm={confirmCancellation} onClose={() => { if (!cancelBusy) setCancelTarget(undefined); }} />}
  </main>;
}
