import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Armchair, Ban, BusFront, CalendarClock, CalendarDays, Check, CheckCircle2, ChevronDown, CircleHelp, CircleX, Copy, Lock, MapPin, Printer, Ticket, TicketCheck, UsersRound, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Alert } from '../components/common/Alert';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Loading } from '../components/common/Loading';
import { useAuth } from '../contexts/AuthContext';
import { accountsApi } from '../services/accounts';
import { apiErrorMessage } from '../services/apiClient';
import type { AccountBookingDto } from '../types/api';
import { formatDate } from '../utils/dates';

type BookingFilter = 'all' | 'upcoming' | 'completed' | 'cancelled';
type CancelTarget = { kind: 'account'; booking: AccountBookingDto };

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

function AccountBookingCard({ booking, onCancel }: {
  booking: AccountBookingDto;
  onCancel: (booking: AccountBookingDto) => void;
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
        <Link to={`/confirmation/${encodeURIComponent(booking.pnr)}?print=1`} className="my-booking-secondary-action"><Printer size={15} /> Print / save PDF</Link>
        {canCancel(booking) && <button type="button" onClick={() => onCancel(booking)} className="my-booking-cancel-action"><CircleX size={15} /> Cancel booking</button>}
      </div>
    </div>
  </article>;
}

export function BookingsPage() {
  const { account, loading: authLoading } = useAuth();
  const [history, setHistory] = useState<Record<BookingFilter, AccountBookingDto[]>>({ all: [], upcoming: [], completed: [], cancelled: [] });
  const [filter, setFilter] = useState<BookingFilter>('all');
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyNotice, setHistoryNotice] = useState('');
  const [visibleCount, setVisibleCount] = useState(8);
  const [cancelTarget, setCancelTarget] = useState<CancelTarget>();
  const [cancelBusy, setCancelBusy] = useState(false);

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

  async function confirmCancellation() {
    if (!cancelTarget) return;
    setCancelBusy(true); setHistoryError(''); setHistoryNotice('');
    try {
      await accountsApi.cancelBooking(cancelTarget.booking.pnr);
      await refreshHistory();
      setHistoryNotice('The booking service confirmed that this reservation is cancelled. No refund is processed by the current service.');
    } catch (cause) {
      setHistoryError(apiErrorMessage(cause, 'Cancellation could not be completed.'));
    } finally { setCancelBusy(false); setCancelTarget(undefined); }
  }

  const counts = history;
  const total = counts.all.length;
  if (authLoading) return <main className="page-shell"><Loading label="Checking your account…" /></main>;

  return <main className="page-shell page-shell-wide my-bookings-page">
    <section className="my-bookings-heading"><div><p className="page-eyebrow page-eyebrow-light">My Bookings</p><h1>All your journeys, together in one place.</h1></div><Link to="/" className="my-bookings-new-trip"><span>Plan a new trip</span><ArrowRight size={17} /></Link></section>

    {account ? <>
      <section className="booking-overview" aria-label="Booking summary">
        {[
          { label: 'All bookings', hint: 'Total reservations', value: counts.all.length, key: 'all' as const, Icon: Ticket, tone: 'all' },
          { label: 'Upcoming', hint: 'Scheduled ahead', value: counts.upcoming.length, key: 'upcoming' as const, Icon: CalendarClock, tone: 'upcoming' },
          { label: 'Completed', hint: 'Past journeys', value: counts.completed.length, key: 'completed' as const, Icon: CheckCircle2, tone: 'completed' },
          { label: 'Cancelled', hint: 'Released seats', value: counts.cancelled.length, key: 'cancelled' as const, Icon: Ban, tone: 'cancelled' },
        ].map(({ label, hint, value, key, Icon, tone }) => (
          <button type="button" key={key} onClick={() => { setFilter(key); setVisibleCount(8); }} className={`booking-overview-item booking-overview-${tone} ${filter === key ? 'booking-overview-active' : ''}`} aria-pressed={filter === key}>
            <span className="booking-overview-icon" aria-hidden="true"><Icon size={19} strokeWidth={1.85} /></span>
            <span className="booking-overview-copy"><span className="booking-overview-label">{label}</span><span className="booking-overview-hint">{hint}</span></span>
            <strong className="booking-overview-count">{value}</strong>
          </button>
        ))}
      </section>
      <section className="my-bookings-section" aria-labelledby="history-title">
        <div className="my-bookings-section-heading"><div><p className="page-eyebrow">Passenger account</p><h2 id="history-title">Your reservations</h2><p>{total ? `${total} reservation${total === 1 ? '' : 's'} linked to ${account.email}` : 'Bookings from this account appear here.'}</p></div><span className="my-bookings-secure"><Lock size={14} strokeWidth={2.2} aria-hidden="true" /> Private to your account</span></div>
        {historyError && <Alert tone="error" className="mb-4">{historyError}</Alert>}
        {historyNotice && <Alert tone="success" className="mb-4">{historyNotice}</Alert>}
        <div className="booking-filter-tabs" role="tablist" aria-label="Filter bookings">{filters.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} onClick={() => { setFilter(item.id); setVisibleCount(8); }} className={filter === item.id ? 'booking-filter-active' : ''}>{item.label}<span>{counts[item.id].length}</span></button>)}</div>
        {historyLoading ? <div className="booking-state-card"><Loading label="Loading your bookings…" /></div> : currentBookings.length ? <div className="my-bookings-list">{visibleBookings.map((booking) => <AccountBookingCard key={booking.pnr} booking={booking} onCancel={(item) => setCancelTarget({ kind: 'account', booking: item })} />)}{currentBookings.length > visibleCount && <button type="button" className="show-more-bookings" onClick={() => setVisibleCount((count) => count + 8)}>Show more bookings <ArrowRight size={15} /></button>}</div> : <div className="booking-state-card"><span className="booking-state-icon"><TicketCheck size={22} /></span><h3>{filter === 'all' ? 'No bookings yet' : `No ${filter} bookings`}</h3><p>{filter === 'all' ? 'When you book a bus, its ticket and trip details will appear here.' : `Your ${filter} journeys will appear here when available.`}</p><Link to="/" className="my-bookings-new-trip"><span>Find a bus</span><ArrowRight size={16} /></Link></div>}
      </section>
    </> : <section className="guest-welcome-panel"><div className="guest-welcome-copy"><span className="booking-state-icon"><CircleHelp size={22} /></span><h2>Looking for a reservation?</h2><p>Enter the PNR and the email address or phone number used when booking. We’ll verify those details before showing ticket information.</p><Link to="/sign-in" className="guest-signin-link">Sign in to see account bookings <ArrowRight size={15} /></Link></div></section>}


    {cancelTarget && <ConfirmDialog title="Cancel this booking?" description="The booking service will apply its cancellation rules and update the reservation status. The current service does not process refunds." confirmLabel="Cancel booking" busy={cancelBusy} onConfirm={confirmCancellation} onClose={() => { if (!cancelBusy) setCancelTarget(undefined); }} />}
  </main>;
}
