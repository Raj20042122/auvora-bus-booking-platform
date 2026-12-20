import { Armchair, CalendarDays, Mail, MapPin, Phone, TicketCheck } from 'lucide-react';
import type { BookingSummary, PassengerDto } from '../../types/api';
import { formatDate } from '../../utils/dates';

function timeLabel(value?: string | null) {
  if (!value) return 'Time unavailable';
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? 'Time unavailable' : parsed.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

export function BookingSummaryCard({ summary }: { summary: BookingSummary }) {
  const { booking, trip, route } = summary;
  const status = booking.status.toUpperCase();
  const confirmed = status === 'CONFIRMED';
  const passengers: PassengerDto[] = booking.passengers?.length ? booking.passengers : [{ name: booking.passenger_name, email: booking.passenger_email, phone: booking.passenger_phone }];
  const operatorLabel = trip ? [trip.operator_name, trip.bus_name !== trip.operator_name ? trip.bus_name : undefined, trip.bus_type].filter(Boolean).join(' · ') : '';
  return <article className="booking-ticket overflow-hidden">
    <div className="ticket-head flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-white sm:px-6">
      <div><p className="text-[10px] font-bold uppercase tracking-[.15em] text-peach">Booking reference</p><p className="mt-0.5 font-display text-lg font-extrabold tracking-wide sm:text-xl">{booking.pnr}</p></div>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${confirmed ? 'bg-[#EAF5EE] text-[#1E6240]' : status === 'CANCELLED' ? 'booking-status-cancelled' : 'bg-slate-200 text-slate-700'}`}><TicketCheck size={14} />{status}</span>
    </div>
    <div className="grid gap-0 md:grid-cols-2">
      <div className="space-y-3 border-b border-line p-4 sm:p-5 md:border-b-0 md:border-r">
        <h3 className="ticket-section-title text-xs font-bold uppercase tracking-[.12em]">Journey</h3>
        {route && <div className="flex items-start gap-2.5"><MapPin size={16} className="mt-0.5 shrink-0 text-blue" /><div><p className="text-sm font-semibold text-navy sm:text-base">{route.origin} → {route.destination}</p><p className="mt-0.5 text-xs text-muted">{route.name}</p></div></div>}
        {trip && <div className="flex items-start gap-2.5"><CalendarDays size={16} className="mt-0.5 shrink-0 text-blue" /><div><p className="text-sm font-medium text-navy">{formatDate(trip.travel_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p><p className="mt-0.5 text-xs text-muted">{operatorLabel}</p><p className="mt-0.5 text-xs text-muted">Departure {timeLabel(trip.departure_at)} · Arrival {timeLabel(trip.arrival_at)}</p></div></div>}
        <div className="flex items-start gap-2.5"><Armchair size={16} className="mt-0.5 shrink-0 text-blue" /><div><p className="text-sm font-medium text-navy">Seat{(summary.seats?.length ?? 0) === 1 ? '' : 's'} {(summary.seats?.length ? summary.seats.map((seat) => seat.seat_number).join(', ') : summary.seat?.seat_number) || 'Details unavailable'}</p><p className="mt-0.5 text-xs text-muted">{summary.boardingStop?.name || 'Boarding stop unavailable'} → {summary.dropStop?.name || 'Drop-off stop unavailable'}</p><p className="mt-1.5 text-sm font-semibold text-navy">{booking.total_fare_inr != null ? `Total ${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(booking.total_fare_inr)}` : 'Fare was not recorded for this legacy reservation'}</p></div></div>
      </div>
      <div className="space-y-3 p-4 sm:p-5">
        <h3 className="ticket-section-title text-xs font-bold uppercase tracking-[.12em]">Passenger</h3>
        {passengers.map((passenger, index) => <div key={`${passenger.seat_id ?? index}`} className="rounded-xl bg-canvas p-3"><p className="text-sm font-semibold text-navy">{passenger.name}{passenger.seat_number ? ` · Seat ${passenger.seat_number}` : ''}</p>{passenger.age != null && <p className="mt-0.5 text-xs text-muted">Age {passenger.age}{passenger.gender ? ` · ${passenger.gender}` : ''}</p>}<div className="mt-1.5 flex items-center gap-2 text-xs text-slate-700"><Mail size={14} className="shrink-0 text-blue" /><span className="break-all">{passenger.email}</span></div><div className="mt-1 flex items-center gap-2 text-xs text-slate-700"><Phone size={14} className="shrink-0 text-blue" />{passenger.phone}</div></div>)}
      </div>
    </div>
  </article>;
}
