import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Ban, CalendarClock, CheckCircle2, CircleHelp, CircleX, Download, Ticket, TicketCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BookingSummaryCard } from '../components/booking/BookingSummaryCard';
import { Alert } from '../components/common/Alert';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { Loading } from '../components/common/Loading';
import { useAuth } from '../contexts/AuthContext';
import { accountsApi } from '../services/accounts';
import { apiErrorMessage } from '../services/apiClient';
import type { AccountBookingDto, BookingSummary } from '../types/api';

type BookingFilter = 'all' | 'upcoming' | 'completed' | 'cancelled';
type CancelTarget = { kind: 'account'; booking: AccountBookingDto };

const filters: { id: BookingFilter; label: string }[] = [
  { id: 'all', label: 'All bookings' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

function durationMinutesBetween(start: string | null, end: string | null): number | undefined {
  if (!start || !end) return undefined;
  const s = new Date(start.replace(' ', 'T'));
  const e = new Date(end.replace(' ', 'T'));
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return undefined;
  const mins = Math.round((e.getTime() - s.getTime()) / 60_000);
  return mins > 0 ? mins : undefined;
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
  const summary: BookingSummary = {
    booking,
    trip: {
      id: booking.trip_id,
      route_id: 0,
      bus_name: booking.bus_name,
      operator_name: booking.operator_name ?? undefined,
      bus_type: booking.bus_type,
      travel_date: booking.travel_date,
      departure_at: booking.departure_at,
      arrival_at: booking.arrival_at,
      duration_minutes: durationMinutesBetween(booking.departure_at, booking.arrival_at),
      fare_inr: 0,
    },
    route: {
      id: 0,
      name: `${booking.origin} – ${booking.destination}`,
      origin: booking.origin,
      destination: booking.destination,
    },
    seats: booking.seat_numbers.map((seat_number, index) => ({
      id: booking.seat_ids?.[index] ?? index,
      seat_number,
      available: false,
    })),
  };

  return <div className="my-booking-item">
    <BookingSummaryCard summary={summary} />
    <div className="my-booking-item-actions">
      <Link to={`/confirmation/${encodeURIComponent(booking.pnr)}`} className="my-booking-action-btn"><TicketCheck size={16} /> View e-ticket</Link>
      <Link to={`/confirmation/${encodeURIComponent(booking.pnr)}?print=1`} className="my-booking-action-btn is-primary"><Download size={16} /> Print / save PDF</Link>
      {canCancel(booking) && <button type="button" onClick={() => onCancel(booking)} className="my-booking-action-btn is-danger"><CircleX size={16} /> Cancel booking</button>}
    </div>
  </div>;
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
    <section className="my-bookings-heading">
      <div>
        <p className="bookings-eyebrow"><i aria-hidden="true" />My Bookings</p>
        <h1>All your journeys,<br /><em>together in one place.</em></h1>
        <Link to="/" className="my-bookings-new-trip"><span>Plan a new trip</span><ArrowRight size={17} /></Link>
      </div>
    </section>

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
        <div className="my-bookings-section-heading"><div><p className="page-eyebrow">Passenger account</p><h2 id="history-title">Your reservations</h2><p>{total ? `${total} reservation${total === 1 ? '' : 's'} linked to ${account.email}` : 'Bookings from this account appear here.'}</p></div></div>
        {historyError && <Alert tone="error" className="mb-4">{historyError}</Alert>}
        {historyNotice && <Alert tone="success" className="mb-4">{historyNotice}</Alert>}
        <div className="booking-filter-tabs" role="tablist" aria-label="Filter bookings">{filters.map((item) => <button key={item.id} type="button" role="tab" aria-selected={filter === item.id} onClick={() => { setFilter(item.id); setVisibleCount(8); }} className={filter === item.id ? 'booking-filter-active' : ''}>{item.label}<span>{counts[item.id].length}</span></button>)}</div>
        {historyLoading ? <div className="booking-state-card"><Loading label="Loading your bookings…" /></div> : currentBookings.length ? <div className="my-bookings-list">{visibleBookings.map((booking) => <AccountBookingCard key={booking.pnr} booking={booking} onCancel={(item) => setCancelTarget({ kind: 'account', booking: item })} />)}{currentBookings.length > visibleCount && <button type="button" className="show-more-bookings" onClick={() => setVisibleCount((count) => count + 8)}>Show more bookings <ArrowRight size={15} /></button>}</div> : <div className="booking-state-card"><span className="booking-state-icon"><TicketCheck size={22} /></span><h3>{filter === 'all' ? 'No bookings yet' : `No ${filter} bookings`}</h3><p>{filter === 'all' ? 'When you book a bus, its ticket and trip details will appear here.' : `Your ${filter} journeys will appear here when available.`}</p><Link to="/" className="my-bookings-new-trip"><span>Find a bus</span><ArrowRight size={16} /></Link></div>}
      </section>
    </> : <section className="guest-welcome-panel"><div className="guest-welcome-copy"><span className="booking-state-icon"><CircleHelp size={22} /></span><h2>Looking for a reservation?</h2><p>Enter the PNR and the email address or phone number used when booking. We’ll verify those details before showing ticket information.</p><Link to="/sign-in" className="guest-signin-link">Sign in to see account bookings <ArrowRight size={15} /></Link></div></section>}


    {cancelTarget && <ConfirmDialog title="Cancel this booking?" description="The booking service will apply its cancellation rules and update the reservation status. The current service does not process refunds." confirmLabel="Cancel booking" busy={cancelBusy} onConfirm={confirmCancellation} onClose={() => { if (!cancelBusy) setCancelTarget(undefined); }} />}
  </main>;
}
