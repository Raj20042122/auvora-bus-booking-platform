import type { ReactNode } from 'react';
import { Armchair, BusFront, CalendarDays, CheckCircle2, Mail, MapPin, Phone, TicketCheck, UserRound, Wallet } from 'lucide-react';
import type { BookingSummary, PassengerDto } from '../../types/api';
import { formatDate } from '../../utils/dates';

function timeLabel(value?: string | null) {
  if (!value) return 'Time unavailable';
  const parsed = new Date(value.replace(' ', 'T'));
  return Number.isNaN(parsed.getTime()) ? 'Time unavailable' : parsed.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}

function durationLabel(minutes?: number) {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hrs}h${mins ? ` ${mins}m` : ''}`;
}

export function BookingSummaryCard({ summary, greeting, footer }: { summary: BookingSummary; greeting?: string; footer?: ReactNode }) {
  const { booking, trip, route } = summary;
  const status = booking.status.toUpperCase();
  const confirmed = status === 'CONFIRMED';
  const passengers: PassengerDto[] = booking.passengers?.length ? booking.passengers : [{ name: booking.passenger_name, email: booking.passenger_email, phone: booking.passenger_phone }];
  const operatorLabel = trip ? [trip.operator_name, trip.bus_name !== trip.operator_name ? trip.bus_name : undefined, trip.bus_type].filter(Boolean).join(' · ') : '';
  const seatLabel = (summary.seats?.length ? summary.seats.map((seat) => seat.seat_number).join(', ') : summary.seat?.seat_number) || 'Details unavailable';
  const fareFormatted = booking.total_fare_inr != null ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(booking.total_fare_inr) : null;
  const journeyDuration = durationLabel(trip?.duration_minutes ?? route?.duration_minutes);

  return <article className="boarding-pass">
    <div className="boarding-pass-head">
      <div className="boarding-pass-brand">
        <img src="/images/auvora-mark.svg" alt="" aria-hidden="true" />
        <div className="boarding-pass-brand-copy">
          {greeting ? (
            <>
              <p className="boarding-pass-kicker"><CheckCircle2 size={13} aria-hidden="true" /> Booking {status.toLowerCase()}</p>
              <h1 className="boarding-pass-greeting">{greeting}</h1>
            </>
          ) : (
            <>
              <p className="boarding-pass-pnr-label">Booking reference (PNR)</p>
              <p className="boarding-pass-pnr">{booking.pnr}</p>
            </>
          )}
        </div>
      </div>

      <div className="boarding-pass-head-right">
        {greeting && (
          <div className="boarding-pass-pnr-box">
            <span>PNR</span>
            <strong>{booking.pnr}</strong>
          </div>
        )}
        <span className={`boarding-pass-status ${confirmed ? 'is-confirmed' : status === 'CANCELLED' ? 'is-cancelled' : 'is-neutral'}`}>
          <TicketCheck size={14} />{status}
        </span>
      </div>
    </div>

    <div className="boarding-pass-body">
      {route && (
        <div className="boarding-pass-route">
          <div className="boarding-pass-stop">
            <span className="boarding-pass-icon"><MapPin size={19} /></span>
            <div>
              <p className="boarding-pass-city">{route.origin}</p>
              <p className="boarding-pass-time">{timeLabel(trip?.departure_at)}</p>
            </div>
          </div>
          <div className="boarding-pass-track" aria-hidden="true">
            <span className="boarding-pass-bus"><BusFront size={17} /></span>
            {journeyDuration && <span className="boarding-pass-duration">{journeyDuration}</span>}
          </div>
          <div className="boarding-pass-stop is-end">
            <span className="boarding-pass-icon"><MapPin size={19} /></span>
            <div>
              <p className="boarding-pass-city">{route.destination}</p>
              <p className="boarding-pass-time">{timeLabel(trip?.arrival_at)}</p>
            </div>
          </div>
        </div>
      )}

      <div className="boarding-pass-grid">
        <div className="boarding-pass-section">
          <h3>Journey details</h3>
          <div className="boarding-pass-details">
            {trip && (
              <div className="boarding-pass-kv">
                <CalendarDays size={16} />
                <div>
                  <span>Travel date</span>
                  <strong>{formatDate(trip.travel_date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</strong>
                </div>
              </div>
            )}
            {operatorLabel && (
              <div className="boarding-pass-kv">
                <BusFront size={16} />
                <div>
                  <span>Bus service</span>
                  <strong>{operatorLabel}</strong>
                </div>
              </div>
            )}
            <div className="boarding-pass-kv">
              <MapPin size={16} />
              <div>
                <span>Boarding → Dropping</span>
                <strong>{summary.boardingStop?.name || 'Boarding stop unavailable'} → {summary.dropStop?.name || 'Drop-off stop unavailable'}</strong>
              </div>
            </div>
            <div className="boarding-pass-kv">
              <Armchair size={16} />
              <div>
                <span>Seat{(summary.seats?.length ?? 0) === 1 ? '' : 's'}</span>
                <strong>{seatLabel}</strong>
              </div>
            </div>
          </div>

          <div className="boarding-pass-fare">
            <span><Wallet size={16} /> Total fare</span>
            <strong>{fareFormatted ?? 'Not recorded'}</strong>
          </div>
        </div>

        <div className="boarding-pass-section boarding-pass-passengers">
          <h3>Passenger{passengers.length === 1 ? '' : 's'} <span>{passengers.length}</span></h3>
          <div className="boarding-pass-pax-list">
            {passengers.map((passenger, index) => (
              <div key={`${passenger.seat_id ?? index}`} className="boarding-pass-pax">
                <div className="boarding-pass-pax-top">
                  <span className="boarding-pass-avatar" aria-hidden="true"><UserRound size={17} /></span>
                  <div className="min-w-0 flex-1">
                    <strong>{passenger.name}</strong>
                    {passenger.age != null && <p>Age {passenger.age}{passenger.gender ? ` · ${passenger.gender}` : ''}</p>}
                  </div>
                  {passenger.seat_number && <span className="boarding-pass-seat-pill">Seat {passenger.seat_number}</span>}
                </div>
                <div className="boarding-pass-pax-contact">
                  <span><Mail size={14} /><em className="break-all not-italic">{passenger.email}</em></span>
                  <span><Phone size={14} />{passenger.phone}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>

    {footer && (
      <div className="boarding-pass-perforation" aria-hidden="true">
        <span className="bp-notch bp-notch-left" />
        <span className="bp-dash" />
        <span className="bp-notch bp-notch-right" />
      </div>
    )}
    {footer}
  </article>;
}
